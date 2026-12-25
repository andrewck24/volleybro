import assert from "node:assert/strict";
import { readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { parse as parseYaml } from "yaml";
import {
  fixture,
  run,
  updateApi,
  prepareAcceptedRelease,
  type Workflow,
  type WorkflowJob,
} from "./support/release-controls-fixture.ts";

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

test("normal retry from an advanced trusted controller stages the same old application SHA", async (t) => {
  const f = await fixture(t);
  const env = {
    GITHUB_EVENT_NAME: "workflow_dispatch",
    RELEASE_PR_NUMBER: "1",
    RELEASE_SHA: f.merge,
    CONTROLLER_SHA: f.merge,
  };
  const original = run(f, "authorize-retry", env);
  assert.equal(original.status, 0, original.stderr);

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
      "reject-regression",
      "production-acceptance",
      "accept-production-smoke",
    ].filter((id) => evalIf(jobs[id]!.if, needs));
  assert.deepEqual(runs(classify("regression")), ["reject-regression"]);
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

const downloads = (job: WorkflowJob) =>
  stepsOf(job).filter((s) => s.uses?.startsWith("actions/download-artifact"));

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
