import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { parse as parseYaml } from "yaml";
import {
  fixture,
  run,
  updateApi,
  type Workflow,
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
  await updateApi(f, { project: { id: "test", ssoProtection: null } });
  const denied = run(f, "promote");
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
  const missing = run(f, "stage", { ...bound, RELEASE_AUTHORIZATION: "" });
  assert.match(missing.stderr, /authorization does not match/);
  assert.equal(run(f, "stage", bound).status, 0);
  const { calls } = JSON.parse(await readFile(f.statePath, "utf8"));
  for (const action of ["promote", "classify-smoke", "finalize"]) {
    const denied = run(f, action, {
      ...bound,
      GITHUB_TRIGGERING_ACTOR: "outsider",
    });
    assert.notEqual(denied.status, 0, action);
    assert.match(denied.stderr, /release owner dispatch/);
    assert.deepEqual(
      JSON.parse(await readFile(f.statePath, "utf8")).calls,
      calls,
    );
  }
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

test("staging rejects a candidate that omits the deployed production source", async (t) => {
  const f = await fixture(t);
  const tree = f.git(["rev-parse", `${f.deployed}^{tree}`]);
  const unmerged = f.git(["commit-tree", tree, "-p", f.deployed, "-m", "live"]);
  await updateApi(f, { baselineSha: unmerged });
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

function evalIf(
  expression: string | undefined,
  needs: Needs,
  isCancelled = false,
) {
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
    .replace(/cancelled\(\)/g, String(isCancelled));
  return new Function("needs", `return (${js});`)(needsContext);
}

const RESULTS = ["success", "failure", "cancelled", "skipped"];

test("the release is tagged only after an unchanged-auth pass or a successful manual approval", async () => {
  const { jobs } = await loadWorkflow("production-release.yml");
  const { if: condition } = jobs["finalize-release"]!;
  let reached = 0;
  for (const candidate of RESULTS)
    for (const promote of RESULTS)
      for (const classify of RESULTS)
        for (const outcome of ["pass", "infrastructure", "regression", ""])
          for (const auto_accept of ["true", "false", ""])
            for (const approval of RESULTS) {
              const needs = {
                candidate: { result: candidate },
                promote: { result: promote },
                "classify-production-smoke": {
                  result: classify,
                  outputs: { outcome, auto_accept },
                },
                "production-acceptance": { result: approval },
              };
              const isAutoAccepted =
                classify === "success" &&
                outcome === "pass" &&
                auto_accept === "true" &&
                approval === "skipped";
              const isAllowed =
                candidate === "success" &&
                promote === "success" &&
                classify === "success" &&
                outcome !== "regression" &&
                (isAutoAccepted || approval === "success");
              const label = JSON.stringify(needs);
              assert.equal(evalIf(condition, needs), isAllowed, label);
              assert.equal(evalIf(condition, needs, true), false, label);
              reached += Number(isAllowed);
            }
  assert.ok(reached > 0);
  const writers = Object.entries(jobs)
    .filter(([, job]) => job.permissions?.contents === "write")
    .map(([id]) => id);
  assert.deepEqual(writers, ["finalize-release"]);
});

test("a smoke regression fails the run and never opens the manual gate", async () => {
  const { jobs } = await loadWorkflow("production-release.yml");
  const needs = (result: string, outcome: string, auto_accept = "false") => ({
    candidate: { result: "success" },
    promote: { result: "success" },
    "classify-production-smoke": { result, outputs: { outcome, auto_accept } },
  });
  const runs = (value: Needs) =>
    ["reject-regression", "production-acceptance"].filter((id) =>
      evalIf(jobs[id]!.if, value),
    );
  for (const result of ["success", "failure"])
    assert.deepEqual(runs(needs(result, "regression")), ["reject-regression"]);
  assert.deepEqual(runs(needs("success", "infrastructure")), [
    "production-acceptance",
  ]);
  assert.deepEqual(runs(needs("success", "pass")), ["production-acceptance"]);
  assert.deepEqual(runs(needs("success", "pass", "true")), []);
  for (const outcome of ["", "infrastructure", "pass"])
    assert.deepEqual(runs(needs("failure", outcome)), []);
  for (const result of ["cancelled", "skipped"])
    assert.deepEqual(runs(needs(result, "")), []);
  const [step] = jobs["reject-regression"]!.steps;
  assert.equal(spawnSync("bash", ["-ec", step!.run!]).status, 1);
  const environment = jobs["production-acceptance"]!.environment;
  assert.equal(
    typeof environment === "object" && environment.name,
    "production-release-review",
  );
});

test("a push release stops every staging, promoting and tagging action that someone else reruns", async (t) => {
  const f = await fixture(t);
  const outsiders = [
    { GITHUB_TRIGGERING_ACTOR: "outsider" },
    { GITHUB_ACTOR: "outsider" },
  ];
  const assertDenied = async (action: string) => {
    const before = await readFile(f.statePath, "utf8");
    for (const outsider of outsiders) {
      const denied = run(f, action, outsider);
      assert.match(denied.stderr, /Only the release owner/, action);
    }
    assert.equal(await readFile(f.statePath, "utf8"), before, action);
    assert.equal(f.git(["ls-remote", "origin", "refs/tags/v1.0.1"]), "");
  };
  await assertDenied("stage");
  assert.equal(run(f, "stage").status, 0);
  await assertDenied("promote");
  assert.equal(run(f, "promote").status, 0);
  await assertDenied("classify-smoke");
  await assertDenied("finalize");
});

test("the workflow hands each job the run attempt that produced its inputs", async () => {
  const { jobs } = await loadWorkflow("production-release.yml");
  const envOf = (job: string, action: string) =>
    jobs[job]!.steps.find((step) => step.run?.includes(action))?.env;
  for (const job of ["production-smoke", "classify-production-smoke"])
    assert.equal(jobs[job]!.outputs?.run_attempt, "${{ github.run_attempt }}");
  assert.equal(
    envOf("classify-production-smoke", "classify-smoke")?.SMOKE_RUN_ATTEMPT,
    "${{ needs.production-smoke.outputs.run_attempt }}",
  );
  assert.equal(
    envOf("finalize-release", "finalize")?.CLASSIFY_RUN_ATTEMPT,
    "${{ needs.classify-production-smoke.outputs.run_attempt }}",
  );
});

test("a successful classification records its verdict where a later attempt looks for it", async () => {
  const { jobs } = await loadWorkflow("production-release.yml");
  const { steps } = jobs["classify-production-smoke"]!;
  const at = steps.findIndex((step) => step.run?.includes("classify-smoke"));
  const restore = steps
    .slice(0, at)
    .find((step) => step.with?.pattern === "production-release-verdict");
  const record = steps
    .slice(at + 1)
    .find((step) => step.with?.name === "production-release-verdict");
  assert.ok(restore && record);
  assert.equal(record.if, undefined);
  assert.equal(
    steps[at]!.env?.PRIOR_VERDICT_FILE,
    `${restore.with.path}/${path.posix.basename(record.with.path!)}`,
  );
});

test("smoke is classified after any promoted smoke run", async () => {
  const { jobs } = await loadWorkflow("production-release.yml");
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

test("the authorization job holds no deploy token", async () => {
  const { jobs } = await loadWorkflow("production-release.yml");
  assert.doesNotMatch(JSON.stringify(jobs.authorize!), /VERCEL_TOKEN/);
});
