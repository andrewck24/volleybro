import assert from "node:assert/strict";
import {
  execFileSync,
  spawnSync,
  type SpawnSyncReturns,
} from "node:child_process";
import {
  mkdtemp,
  mkdir,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { persistedContractChanges } from "../release-controls/core.ts";
import { parse as parseYaml } from "yaml";
import { commitFiles, initRepository } from "../../test/support/git-fixture.ts";
import {
  cli,
  fixture,
  run,
  updateApi,
  prepareAcceptedRelease,
  type Workflow,
  type WorkflowJob,
} from "../../test/support/release-controls-fixture.ts";

test("stage runs the real CLI and records exact checkout SHA, baseline, and candidate", async (t) => {
  const f = await fixture(t),
    result = run(f, "stage");
  assert.equal(result.status, 0, result.stderr);
  const recorded = JSON.parse(await readFile(f.env.RELEASE_STATE_FILE, "utf8"));
  assert.equal(recorded.sha, f.merge);
  assert.equal(recorded.candidateId, "dpl_cand");
  assert.equal(recorded.releaseMode, "normal");
  assert.equal(recorded.stateVersion, 4);
  assert.deepEqual(recorded.baseline, {
    deploymentId: "dpl_base",
    updatedAt: "1",
    sha: f.deployed,
  });
  for (const candidate of [
    { id: "dpl_other" },
    { target: "preview" },
    { meta: { releaseSha: f.deployed } },
    { alias: ["app.test"] },
    { readyState: "BUILDING" },
  ]) {
    await updateApi(f, { candidate });
    const invalid = run(f, "stage");
    assert.notEqual(invalid.status, 0, JSON.stringify(candidate));
  }
});

test("stage runs the Vercel CLI outside the candidate checkout and deploys that checkout", async (t) => {
  const f = await fixture(t);
  const result = run(f, "stage");
  assert.equal(result.status, 0, result.stderr);
  const { calls, pnpmCwd } = JSON.parse(await readFile(f.statePath, "utf8"));
  const checkout = await realpath(f.repo);
  assert.ok(path.relative(checkout, pnpmCwd).startsWith(".."), pnpmCwd);
  const deploy = calls.find((args: string[]) => args[0] === "dlx");
  assert.equal(deploy[deploy.indexOf("--cwd") + 1], checkout);
});

test("stage stops before the Vercel CLI when the candidate holds config the CLI would run or load", async (t) => {
  for (const file of [
    "vercel.ts",
    "vercel.mts",
    "vercel.js",
    "vercel.mjs",
    "vercel.cjs",
    ".env",
    ".env.local",
  ]) {
    const f = await fixture(t);
    await writeFile(path.join(f.repo, file), "");
    const result = run(f, "stage");
    assert.notEqual(result.status, 0, file);
    assert.ok(result.stderr.includes(file), result.stderr);
    const { calls } = JSON.parse(await readFile(f.statePath, "utf8"));
    assert.equal(
      calls.some((args: string[]) => args[0] === "dlx"),
      false,
      file,
    );
  }
  const f = await fixture(t);
  await writeFile(path.join(f.repo, ".env.example"), "");
  const result = run(f, "stage");
  assert.equal(result.status, 0, result.stderr);
});

test("stage stops before deployment when release mode is unknown", async (t) => {
  const f = await fixture(t);
  for (const override of [{ RELEASE_MODE: "" }, { RELEASE_MODE: "preview" }]) {
    const result = run(f, "stage", override);
    assert.notEqual(result.status, 0, JSON.stringify(override));
  }
  assert.deepEqual(JSON.parse(await readFile(f.statePath, "utf8")).calls, []);
});

test("stage permits protected generated aliases but rejects production or unknown aliases", async (t) => {
  const f = await fixture(t);
  const candidate = {
    alias: ["project-team.vercel.app"],
    automaticAliases: ["project-team.vercel.app"],
  };
  await updateApi(f, { candidate });
  const valid = run(f, "stage");
  assert.equal(valid.status, 0, valid.stderr);
  for (const override of [
    { candidate: { ...candidate, projectId: "other" } },
    { candidate: { ...candidate, automaticAliases: [] } },
    { candidate: { alias: ["app.test"], automaticAliases: ["app.test"] } },
    {
      domains: {
        domains: [{ name: "app.test" }, { name: "project-team.vercel.app" }],
      },
    },
    { project: { id: "test", ssoProtection: null } },
    { domains: { domains: [{ name: "app.test" }], pagination: { next: 123 } } },
  ]) {
    await updateApi(f, {
      candidate,
      project: undefined,
      domains: undefined,
      ...override,
    });
    assert.notEqual(run(f, "stage").status, 0, JSON.stringify(override));
  }
  await updateApi(f, { candidate, project: undefined, domains: undefined });
  assert.equal(run(f, "stage").status, 0);
  const { accepted } = await prepareAcceptedRelease(f, { staged: true });
  await updateApi(f, { project: { id: "test", ssoProtection: null } });
  const denied = run(f, "promote", { RELEASE_STATE_FILE: accepted });
  assert.notEqual(denied.status, 0);
  assert.match(denied.stderr, /Standard Protection/);
  const state = JSON.parse(await readFile(f.statePath, "utf8"));
  assert.equal(state.alias, "dpl_base");
});

test("normal retry preserves merged version SHA and binds owner authorization through staging", async (t) => {
  const f = await fixture(t);
  const env = {
    GITHUB_EVENT_NAME: "workflow_dispatch",
    RELEASE_PR_NUMBER: "1",
    RELEASE_SHA: f.merge,
    CONTROLLER_SHA: f.merge,
  };
  const result = run(f, "authorize-retry", env);
  assert.equal(result.status, 0, result.stderr);
  const authorized = JSON.parse(result.stdout);
  assert.equal(authorized.sha, f.merge);
  assert.equal(authorized.version, "1.0.1");
  assert.deepEqual(authorized.authorization, {
    owner: "release-owner",
    runId: "9",
    pullRequest: "1",
    sha: f.merge,
    mode: "normal-retry",
  });
  const bound = {
    ...env,
    RELEASE_MODE: "normal-retry",
    RELEASE_AUTHORIZATION: JSON.stringify(authorized.authorization),
  };
  assert.equal(run(f, "stage", bound).status, 0);
  const staged = JSON.parse(await readFile(f.env.RELEASE_STATE_FILE, "utf8"));
  assert.deepEqual(staged.reviewedSource, {
    reviewedSha: f.head,
    releaseSha: f.merge,
    tree: f.git(["rev-parse", `${f.merge}^{tree}`]),
  });
  const denied = run(f, "promote", {
    ...bound,
    GITHUB_TRIGGERING_ACTOR: "outsider",
  });
  assert.notEqual(denied.status, 0);
  for (const override of [
    { GITHUB_ACTOR: "outsider" },
    { GITHUB_REF: "refs/heads/other" },
    { RELEASE_SHA: f.head },
  ]) {
    assert.notEqual(
      run(f, "authorize-retry", { ...env, ...override }).status,
      0,
    );
  }
  assert.match(
    run(f, "authorize-retry", { ...env, CONTROLLER_SHA: f.deployed }).stderr,
    /does not match the trusted controller SHA/,
  );
  f.git(["checkout", "--quiet", f.deployed]);
  assert.match(
    run(f, "authorize-retry", { ...env, CONTROLLER_SHA: f.deployed }).stderr,
    /does not contain the authorized release/,
  );
  f.git(["checkout", "--quiet", "main"]);
  const current = JSON.parse(await readFile(f.statePath, "utf8"));
  await updateApi(f, { pr: { ...current.pr, merged: false, state: "open" } });
  assert.notEqual(run(f, "authorize-retry", env).status, 0);
});

test("normal retry uses the selected JS or TS controller for the same old application SHA", async (t) => {
  const f = await fixture(t, { legacyCheckout: true });
  assert.ok(f.legacyEntry);
  const env = {
    GITHUB_EVENT_NAME: "workflow_dispatch",
    RELEASE_PR_NUMBER: "1",
    RELEASE_SHA: f.merge,
    CONTROLLER_SHA: f.merge,
  };
  const original = run(f, "authorize-retry", env, f.legacyEntry);
  assert.equal(original.status, 0, original.stderr);
  assert.equal(JSON.parse(original.stdout).sha, f.merge);

  f.git(["rm", "-r", "scripts"]);
  await writeFile(path.join(f.repo, "README.md"), "Trusted workflow revision");
  f.git(["add", "README.md"]);
  f.git(["commit", "-m", "trusted workflow advances"]);
  const controller = f.git(["rev-parse", "HEAD"]);
  const current = { ...env, CONTROLLER_SHA: controller };
  const retry = run(f, "authorize-retry", current);
  assert.equal(retry.status, 0, retry.stderr);
  assert.deepEqual(JSON.parse(retry.stdout), JSON.parse(original.stdout));

  f.git(["checkout", "--quiet", "--detach", f.merge]);
  assert.match(
    run(f, "authorize-retry", current).stderr,
    /does not match the trusted controller SHA/,
  );
  const staged = run(f, "stage", {
    ...current,
    RELEASE_MODE: "normal-retry",
    RELEASE_AUTHORIZATION: JSON.stringify(
      JSON.parse(retry.stdout).authorization,
    ),
  });
  assert.equal(staged.status, 0, staged.stderr);
  assert.equal(JSON.parse(staged.stdout).sha, f.merge);
  assert.equal(JSON.parse(staged.stdout).controllerSha, controller);
});

test("normal and retry staging reject a merge whose tree differs from its reviewed head before deployment", async (t) => {
  for (const mode of ["normal", "normal-retry"]) {
    const f = await fixture(t);
    await writeFile(
      path.join(f.repo, "CHANGELOG.md"),
      "Unreviewed merge content\n",
    );
    f.git(["add", "CHANGELOG.md"]);
    f.git(["commit", "--amend", "--no-edit"]);
    const sha = f.git(["rev-parse", "HEAD"]);
    const result = run(f, "stage", {
      RELEASE_SHA: sha,
      RELEASE_MODE: mode,
      ...(mode === "normal-retry"
        ? {
            GITHUB_EVENT_NAME: "workflow_dispatch",
            RELEASE_AUTHORIZATION: JSON.stringify({
              owner: "release-owner",
              runId: "9",
              pullRequest: "1",
              sha,
              mode,
            }),
          }
        : {}),
    });
    assert.notEqual(result.status, 0, mode);
    assert.match(result.stderr, /do not have the same tree/);
    const { calls } = JSON.parse(await readFile(f.statePath, "utf8"));
    assert.equal(
      calls.some((args: string[]) => args[0] === "dlx"),
      false,
      mode,
    );
  }
});

test("normal staging rejects a candidate that omits the deployed hotfix ancestry", async (t) => {
  const f = await fixture(t);
  await updateApi(f, {
    alias: "dpl_hotfix",
    baselineSha: f.hotfix,
    deploymentShas: { dpl_hotfix: f.hotfix },
  });
  const result = run(f, "stage");
  assert.notEqual(result.status, 0);
  assert.match(
    result.stderr,
    /does not contain the deployed production source/,
  );
});

async function classifyDiff(
  t: TestContext,
  before: Record<string, string>,
  after: Record<string, string>,
) {
  const root = await mkdtemp(path.join(os.tmpdir(), "release-classify-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (args: string[]) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  git(["init", "-b", "main"]);
  git(["config", "user.email", "test@example.invalid"]);
  git(["config", "user.name", "Test"]);
  const commit = async (files: Record<string, string>) => {
    for (const [file, content] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(root, file)), { recursive: true });
      await writeFile(path.join(root, file), content);
    }
    git(["add", "."]);
    git(["commit", "-m", "c", "--allow-empty"]);
    return git(["rev-parse", "HEAD"]);
  };
  const baseline = await commit(before);
  const sha = await commit(after);
  const prev = process.cwd();
  process.chdir(root);
  try {
    return await persistedContractChanges({ baseline: { sha: baseline }, sha });
  } finally {
    process.chdir(prev);
  }
}

const json = (value: unknown) => `${JSON.stringify(value)}\n`;

test("tooling-only paths are unrelated to production data", async (t) => {
  const paths = [
    ".agents/skills/x/SKILL.md",
    ".claude/settings.json",
    ".storybook/main.ts",
    ".husky/pre-commit",
    "AGENTS.md",
    "CLAUDE.md",
    "DESIGN.md",
    "skills-lock.json",
    "commitlint.config.js",
    "commitlint.title.config.js",
    "playwright.config.ts",
    "tsconfig.json",
    ".worktreeinclude",
    ".markdownlint.jsonc",
    ".nvmrc",
  ];
  const result = await classifyDiff(
    t,
    { "a.txt": "1" },
    Object.fromEntries(paths.map((p) => [p, "x"])),
  );
  assert.deepEqual(result.unclassifiedPaths, []);
  assert.deepEqual(result.contractPaths, []);
});

test("app source outside the known-unrelated paths is a contract path", async (t) => {
  const result = await classifyDiff(
    t,
    { "a.txt": "1" },
    {
      "src/app/sw.ts": "x",
      "src/hooks/use-x.ts": "x",
      "src/lib/x.ts": "x",
      "src/components/x.tsx": "x",
      "src/lib/__tests__/x.test.ts": "x",
      "src/applications/usecases/game/update-set.usecase.ts": "x",
      "pnpm-lock.yaml": "x",
      "pnpm-workspace.yaml": "x",
    },
  );
  assert.deepEqual(result.unclassifiedPaths, []);
  assert.deepEqual(result.contractPaths, [
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "src/app/sw.ts",
    "src/applications/usecases/game/update-set.usecase.ts",
    "src/hooks/use-x.ts",
    "src/lib/x.ts",
  ]);
});

test("a pull request that adds an unclassified path fails before any release", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "release-pr-paths-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (args: string[]) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  git(["init", "-b", "main"]);
  git(["config", "user.email", "test@example.invalid"]);
  git(["config", "user.name", "Test"]);
  const commit = async (file: string) => {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), "x");
    git(["add", "."]);
    git(["commit", "-m", "c"]);
    return git(["rev-parse", "HEAD"]);
  };
  const check = (baseSha: string, headSha: string) => {
    git(["checkout", "--quiet", headSha]);
    return spawnSync(process.execPath, [cli, "check-path-classification"], {
      cwd: root,
      env: { ...process.env, BASE_SHA: baseSha },
      encoding: "utf8",
    });
  };
  const base = await commit("README.md");
  git(["checkout", "-b", "pr"]);
  const classified = await commit("src/lib/x.ts");
  const unknown = await commit("middleware.ts");
  git(["checkout", "main"]);
  const moved = await commit("unrelated-on-main.txt");
  const passed = check(base, classified);
  assert.equal(passed.status, 0, passed.stderr);
  const failed = check(moved, unknown);
  assert.notEqual(failed.status, 0);
  assert.match(
    failed.stderr,
    /cannot classify these paths .*: middleware\.ts\. Add a pattern/,
  );
});

test("CI runs exactly one release path check against the PR base for either entry extension", async (t) => {
  const { steps } = (await loadWorkflow("ci.yml")).jobs.static!;
  const checkout = steps.find((s) => s.uses?.startsWith("actions/checkout"));
  assert.equal(checkout?.with["fetch-depth"], 0);
  const check = steps.find((s) => s.run?.includes("check-path-classification"));
  assert.ok(check?.run);
  assert.equal(check.if, "github.event_name == 'pull_request'");

  const cwd = await mkdtemp(path.join(os.tmpdir(), "ci-release-path-check-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  initRepository(cwd);
  const base = await commitFiles(cwd, { "README.md": "base" }, "base");
  await commitFiles(cwd, { "README.md": "head" }, "head");
  const scriptDir = path.join(cwd, "scripts");
  for (const extensions of [[], ["js"], ["ts"], ["js", "ts"]]) {
    await rm(scriptDir, { recursive: true, force: true });
    await mkdir(scriptDir);
    for (const extension of extensions)
      await writeFile(
        path.join(scriptDir, `release-controls.${extension}`),
        `console.log(${JSON.stringify(extension)}, process.env.BASE_SHA, process.argv[2]);`,
      );
    const result: SpawnSyncReturns<string> = spawnSync(
      "bash",
      ["-ec", check.run],
      {
        cwd,
        encoding: "utf8",
      },
    );
    if (extensions.length === 1) {
      assert.equal(result.status, 0, result.stderr);
      assert.equal(
        result.stdout,
        `${extensions[0]} ${base} check-path-classification\n`,
      );
    } else {
      assert.notEqual(result.status, 0);
      assert.match(
        result.stderr,
        /Expected exactly one release controller entry/,
      );
      assert.equal(result.stdout, "");
    }
  }
});

test("vercel.json is unrelated only when just the git key changed", async (t) => {
  const base = {
    git: { deploymentEnabled: { main: false, b: false } },
    crons: [],
  };
  const git = await classifyDiff(
    t,
    { "vercel.json": json(base) },
    {
      "vercel.json": json({
        ...base,
        git: { deploymentEnabled: { main: false } },
      }),
    },
  );
  assert.deepEqual(git.unclassifiedPaths, []);
  const other = await classifyDiff(
    t,
    { "vercel.json": json(base) },
    {
      "vercel.json": json({
        ...base,
        crons: [{ path: "/x", schedule: "* * * * *" }],
      }),
    },
  );
  assert.deepEqual(other.unclassifiedPaths, ["vercel.json"]);
});

test("package.json tooling changes are unrelated, dependencies are a contract, unknown keys are not", async (t) => {
  const base = {
    version: "1.0.0",
    scripts: { a: "a" },
    packageManager: "pnpm@9.0.0",
    devDependencies: { a: "1.0.0" },
  };
  const tooling = await classifyDiff(
    t,
    { "package.json": json(base) },
    {
      "package.json": json({
        version: "1.0.1",
        scripts: { a: "a", b: "b" },
        packageManager: "pnpm@10.0.0",
        devDependencies: { a: "2.0.0" },
      }),
    },
  );
  assert.deepEqual(tooling.unclassifiedPaths, []);
  assert.deepEqual(tooling.contractPaths, []);
  const unknown = await classifyDiff(
    t,
    { "package.json": json(base) },
    { "package.json": json({ ...base, engines: { node: "22" } }) },
  );
  assert.deepEqual(unknown.unclassifiedPaths, ["package.json"]);
  const dependency = await classifyDiff(
    t,
    { "package.json": json(base) },
    { "package.json": json({ ...base, dependencies: { b: "1.0.0" } }) },
  );
  assert.deepEqual(dependency.unclassifiedPaths, []);
  assert.deepEqual(dependency.contractPaths, ["package.json"]);
});

const workflowDir = new URL("../../.github/workflows/", import.meta.url);

const loadWorkflow = async (name: string) =>
  parseYaml(await readFile(new URL(name, workflowDir), "utf8")) as Workflow;

type Needs = Record<
  string,
  { result: string; outputs?: Record<string, string> }
>;

function evalIf(expression: string | undefined, needs: Needs) {
  const needsContext = Object.fromEntries(
    Object.entries(needs).map(([id, { result, outputs = {} }]) => [
      id,
      {
        result,
        outputs: new Proxy(outputs, {
          get: (o, key) => o[key as string] ?? "",
        }),
      },
    ]),
  );
  const js = String(expression)
    .replace(/needs\.([\w-]+)\./g, (_, id) => `needs["${id}"].`)
    .replace(/always\(\)/g, "true")
    .replace(/cancelled\(\)/g, "false");
  return new Function("needs", `return (${js});`)(needsContext);
}

test("production release routes each smoke outcome to exactly one path", async () => {
  const { jobs } = await loadWorkflow("production-release.yml");
  const classify = (outcome: string, auto_accept = "false") => ({
    candidate: { result: "success" },
    promote: { result: "success" },
    "production-smoke": { result: "success" },
    "classify-production-smoke": {
      result: "success",
      outputs: { outcome, auto_accept },
    },
    "production-acceptance": { result: "skipped" },
    "accept-production-smoke": { result: "skipped" },
  });
  const runs = (needs: Needs) =>
    [
      "recover-failed-release",
      "production-acceptance",
      "accept-production-smoke",
    ].filter((id) => evalIf(jobs[id]!.if, needs));
  assert.deepEqual(runs(classify("regression")), ["recover-failed-release"]);
  assert.deepEqual(runs(classify("infrastructure")), ["production-acceptance"]);
  assert.deepEqual(runs(classify("pass", "false")), ["production-acceptance"]);
  assert.deepEqual(runs(classify("pass", "true")), ["accept-production-smoke"]);
  assert.deepEqual(
    runs({
      ...classify("pass", "true"),
      "classify-production-smoke": { result: "failure" },
    }),
    ["production-acceptance"],
  );
  const classifies = (promote: string, smoke: string) =>
    evalIf(jobs["classify-production-smoke"]!.if, {
      candidate: { result: "success" },
      promote: { result: promote },
      "production-smoke": { result: smoke },
    });
  for (const smoke of ["success", "failure", "skipped"])
    assert.equal(classifies("success", smoke), true);
  assert.equal(classifies("failure", "skipped"), false);
  const gate = (result: string) => ({
    ...classify("pass", "false"),
    "production-acceptance": { result },
  });
  const recover = jobs["recover-failed-release"]!.if;
  assert.equal(evalIf(recover, gate("failure")), true);
  assert.equal(evalIf(recover, gate("success")), false);
});

test("every job downstream of the hotfix-only job opts out of the implicit success() check", async () => {
  const { jobs } = await loadWorkflow("production-release.yml");
  const needsOf = (id: string) => [jobs[id]!.needs ?? []].flat();
  const downstream = (id: string): boolean =>
    needsOf(id).some((need) => need === "authorize-hotfix" || downstream(need));
  const unguarded = Object.keys(jobs).filter(
    (id) => downstream(id) && !String(jobs[id]!.if).includes("always()"),
  );
  assert.deepEqual(unguarded, []);
  const sourceQa = (candidate: string) =>
    evalIf(jobs["source-qa"]!.if, { candidate: { result: candidate } });
  assert.equal(sourceQa("success"), true);
  assert.equal(sourceQa("failure"), false);
});

test("finalize needs both acceptance jobs and runs only when exactly one succeeded", async () => {
  const { jobs } = await loadWorkflow("production-release.yml");
  const job = jobs["finalize-release"]!;
  const finalize = (human: string, smoke: string) =>
    evalIf(job.if, {
      candidate: { result: "success" },
      "production-acceptance": { result: human },
      "accept-production-smoke": { result: smoke },
    });
  assert.equal(finalize("success", "skipped"), true);
  assert.equal(finalize("skipped", "success"), true);
  assert.equal(finalize("success", "success"), false);
  assert.equal(finalize("skipped", "skipped"), false);
  assert.equal(finalize("failure", "skipped"), false);
  assert.equal(finalize("skipped", "failure"), false);
  for (const id of ["production-acceptance", "accept-production-smoke"]) {
    const upload = jobs[id]!.steps.find((step) =>
      step.uses?.startsWith("actions/upload-artifact"),
    );
    assert.ok(
      downloads(job).some((step) => step.with.name === upload!.with.name),
      `finalize-release downloads what ${id} uploads`,
    );
  }
});

test("every job referenced by a condition or output is declared in needs", async () => {
  const { jobs } = await loadWorkflow("production-release.yml");
  for (const [id, job] of Object.entries(jobs)) {
    const used = new Set(
      [
        ...JSON.stringify({ ...job, needs: undefined }).matchAll(
          /needs\.([\w-]+)\./g,
        ),
      ].map((match) => match[1]),
    );
    for (const dep of used)
      assert.ok([job.needs ?? []].flat().includes(dep!), `${id} uses ${dep}`);
  }
  const summary = jobs["failure-summary"]!.needs!;
  for (const id of Object.keys(jobs).filter((id) => id !== "failure-summary"))
    assert.ok(summary.includes(id), `failure-summary needs ${id}`);
});

test("jobs in the production-smoke environment hold no artifact, deploy token or credentials", async () => {
  let checked = 0;
  for (const file of [
    "production-release.yml",
    "production-smoke-keepalive.yml",
  ]) {
    const workflow = await loadWorkflow(file);
    for (const [id, job] of Object.entries(workflow.jobs)) {
      if (
        (typeof job.environment === "object"
          ? job.environment.name
          : job.environment) !== "production-smoke"
      )
        continue;
      checked += 1;
      const text = JSON.stringify(job);
      const where = `${file}:${id}`;
      assert.doesNotMatch(text, /upload-artifact/, where);
      assert.doesNotMatch(
        text,
        /VERCEL_TOKEN|GH_TOKEN|github\.token|RELEASE_TOKEN/,
        where,
      );
      assert.equal(job.concurrency, undefined, where);
      assert.ok(
        Object.keys(job.permissions ?? {}).every((k) => k === "contents"),
        where,
      );
      for (const step of job.steps.filter((s) =>
        s.uses?.startsWith("actions/checkout"),
      ))
        assert.equal(step.with?.["persist-credentials"], false, where);
    }
    assert.doesNotMatch(
      JSON.stringify(workflow.env ?? {}),
      /VERCEL_TOKEN/,
      file,
    );
  }
  assert.equal(checked, 2);
  const { jobs } = await loadWorkflow("production-release.yml");
  const checkout = jobs["production-smoke"]!.steps.find((s) =>
    s.uses?.startsWith("actions/checkout"),
  );
  assert.equal(checkout?.with.ref, "${{ github.workflow_sha }}");
  const cookieMask = jobs["production-smoke"]!.steps.findIndex((s) =>
    s.run?.includes("::add-mask::"),
  );
  const smoke = jobs["production-smoke"]!.steps.findIndex(
    (s) => s.id === "smoke",
  );
  assert.ok(cookieMask >= 0 && cookieMask < smoke);
  assert.equal(
    jobs["production-smoke"]!.steps[smoke]?.["continue-on-error"],
    true,
  );
  const classifyStep = jobs["classify-production-smoke"]!.steps.find((s) =>
    s.run?.includes("classify-smoke"),
  );
  assert.equal(classifyStep?.env?.VERCEL_TOKEN, "${{ secrets.VERCEL_TOKEN }}");
});

const stepsOf = (job: WorkflowJob) => job.steps ?? [];

const checkouts = (job: WorkflowJob) =>
  stepsOf(job).filter((s) => s.uses?.startsWith("actions/checkout"));

const downloads = (job: WorkflowJob) =>
  stepsOf(job).filter((s) => s.uses?.startsWith("actions/download-artifact"));

const assertCandidateHistoryOnly = (job: WorkflowJob) => {
  assert.equal(job["cache-mode"], "none");
  assert.doesNotMatch(JSON.stringify(job), /pnpm/);
  const history = checkouts(job);
  assert.equal(history.length, 1);
  assert.equal(history[0]!.with.ref, "${{ needs.candidate.outputs.sha }}");
  assert.equal(history[0]!.with["fetch-depth"], 0);
  assert.equal(history[0]!.with["persist-credentials"], false);
  assert.equal(history[0]!.with["sparse-checkout"], ".nvmrc");
};

test("source-qa plans the compatibility suite from candidate history without running candidate code", async () => {
  const { jobs } = await loadWorkflow("production-release.yml");
  assertCandidateHistoryOnly(jobs["source-qa"]!);
});

test("recovery-receipt runs no candidate code and reads only the trusted controller, source state and one report", async () => {
  const { jobs } = await loadWorkflow("production-release.yml");
  const job = jobs["recovery-receipt"]!;
  assertCandidateHistoryOnly(job);
  const reportDownload = downloads(job).find(
    (s) => s.with.name === "release-compatibility-report",
  );
  const needed = (required: string) =>
    evalIf(reportDownload!.if, {
      "source-qa": {
        result: "success",
        outputs: { compatibility_required: required },
      },
    });
  assert.equal(needed("true"), true);
  assert.equal(needed("false"), false);
  assert.deepEqual(
    downloads(job)
      .map((step) => step.with.name)
      .sort(),
    [
      "production-release-source-state",
      "release-compatibility-report",
      "trusted-release-controller",
    ],
  );
  for (const step of downloads(job)) {
    assert.equal(step.with.pattern, undefined);
    assert.equal(step.with["merge-multiple"], undefined);
  }
  const runs = stepsOf(job).filter((s) => s.run);
  assert.equal(runs.length, 1);
  assert.match(runs[0]!.run!, /\brecord-recovery-evidence\s*$/);
  const upload = stepsOf(job).find((s) =>
    s.uses?.startsWith("actions/upload-artifact"),
  );
  assert.ok(
    downloads(jobs.promote!).some((s) => s.with.name === upload!.with.name),
    "promote downloads the accepted state this job uploads",
  );
});

test("recovery-evidence holds no GitHub token, runs no controller and uploads only its report", async () => {
  const { jobs } = await loadWorkflow("production-release.yml");
  const job = jobs["recovery-evidence"]!;
  assert.doesNotMatch(
    JSON.stringify(job),
    /GH_TOKEN|github\.token|RELEASE_TOKEN|VERCEL_TOKEN|release-controls|record-recovery-evidence|production-release-accepted-state/,
  );
  assert.deepEqual(downloads(job), []);
  assert.equal(job.permissions.actions, undefined);
  for (const step of checkouts(job))
    assert.equal(step.with["persist-credentials"], false);
  const evidence = (required: string, result = "success") => ({
    candidate: { result: "success" },
    "source-qa": { result, outputs: { compatibility_required: required } },
  });
  assert.equal(evalIf(job.if, evidence("true")), true);
  assert.equal(evalIf(job.if, evidence("false")), false);
  assert.equal(evalIf(job.if, evidence("true", "failure")), false);
  const receipt = (required: string, evidenceResult: string) => ({
    candidate: { result: "success" },
    "source-qa": {
      result: "success",
      outputs: { compatibility_required: required },
    },
    "recovery-evidence": { result: evidenceResult },
  });
  const gate = jobs["recovery-receipt"]!.if;
  assert.equal(evalIf(gate, receipt("true", "success")), true);
  assert.equal(evalIf(gate, receipt("true", "skipped")), false);
  assert.equal(evalIf(gate, receipt("true", "failure")), false);
  assert.equal(evalIf(gate, receipt("false", "skipped")), true);
  const uploads = stepsOf(job).filter((s) =>
    s.uses?.startsWith("actions/upload-artifact"),
  );
  assert.deepEqual(
    uploads.map((s) => s.with.name),
    ["release-compatibility-report"],
  );
  assert.doesNotMatch(JSON.stringify(jobs.promote!.if), /recovery-evidence/);
});

test("only the hotfix authorization job references VERCEL_TOKEN before staging, and only for a verified hotfix mode", async () => {
  const { jobs } = await loadWorkflow("production-release.yml");
  assert.doesNotMatch(JSON.stringify(jobs.authorize!), /VERCEL_TOKEN/);
  assert.match(
    JSON.stringify(jobs["authorize-hotfix"]!),
    /secrets\.VERCEL_TOKEN/,
  );
  const hotfix = (mode: string, result: string) => ({
    authorize: { result, outputs: { mode } },
  });
  assert.equal(
    evalIf(jobs["authorize-hotfix"]!.if, hotfix("hotfix", "success")),
    true,
  );
  for (const mode of ["normal", "normal-retry"])
    assert.equal(
      evalIf(jobs["authorize-hotfix"]!.if, hotfix(mode, "success")),
      false,
    );

  const candidate = (
    mode: string,
    hotfixResult: string,
    release: string,
    hotfixRelease = "",
  ) => ({
    authorize: { result: "success", outputs: { mode, release } },
    "authorize-hotfix": {
      result: hotfixResult,
      outputs: { release: hotfixRelease },
    },
  });
  const runs = (...args: Parameters<typeof candidate>) =>
    evalIf(jobs.candidate!.if, candidate(...args));
  assert.equal(runs("normal", "skipped", "true"), true);
  assert.equal(runs("normal", "skipped", "false"), false);
  assert.equal(runs("hotfix", "success", "false", "true"), true);
  assert.equal(runs("hotfix", "success", "", "false"), false);
  assert.equal(runs("normal-retry", "skipped", ""), true);
  assert.equal(runs("hotfix", "failure", ""), false);
});
