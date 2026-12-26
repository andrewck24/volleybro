import assert from "node:assert/strict";
import { readFile, writeFile, chmod } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import {
  fixture,
  run,
  updateApi,
  prepareFinalRelease,
  outputsOf,
  type Fixture,
} from "./support/release-controls-fixture.ts";

test("promotion blocks stale baselines and pending candidates before calling Vercel", async (t) => {
  const f = await fixture(t);
  assert.equal(run(f, "stage").status, 0);
  let result = run(f, "promote", { RELEASE_SHA: f.head });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Release state SHA mismatch/);
  await updateApi(f, { alias: "dpl_other" });
  result = run(f, "promote");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /baseline changed/);
  await updateApi(f, { alias: "dpl_base", readiness: "BUILDING" });
  assert.notEqual(run(f, "promote").status, 0);
  let state = JSON.parse(await readFile(f.statePath, "utf8"));
  assert.equal(
    state.calls.some((args: string[]) =>
      args.includes("/v10/projects/test/promote/dpl_cand"),
    ),
    false,
  );
  await updateApi(f, { readiness: "READY" });
  await writeFile(f.env.GITHUB_OUTPUT, "");
  result = run(f, "promote");
  assert.equal(result.status, 0, result.stderr);
  state = JSON.parse(await readFile(f.statePath, "utf8"));
  assert.equal(state.alias, "dpl_cand");
  const outputs = await outputsOf(f);
  assert.equal(outputs.production_deployment_id, "dpl_cand");
  assert.equal(outputs.production_sha, f.merge);
  for (const mutationStatus of [403, 404]) {
    await updateApi(f, { alias: "dpl_base", mutationStatus });
    const denied = run(f, "promote");
    assert.notEqual(denied.status, 0);
    assert.match(denied.stderr, /Vercel API (403|404)/);
  }
  await updateApi(f, { alias: "dpl_base", mutationStatus: 0, delayPolls: 2 });
  assert.equal(run(f, "promote").status, 0);
  await updateApi(f, { alias: "dpl_base", neverTransition: true });
  const queued = run(f, "promote");
  assert.notEqual(queued.status, 0);
  assert.match(queued.stderr, /not confirmed/);
});

test("finalize tags only the promoted exact SHA and repeats without duplicate Release", async (t) => {
  const f = await fixture(t);
  await prepareFinalRelease(f);
  await updateApi(f, { alias: "dpl_base" });
  let result = run(f, "finalize");
  assert.match(result.stderr, /before candidate is confirmed on production/);
  await updateApi(f, { alias: "dpl_cand" });
  result = run(f, "finalize", { GITHUB_RUN_ATTEMPT: "2" });
  assert.match(result.stderr, /different workflow run or attempt/);
  assert.equal(f.git(["tag", "--list", "v1.0.1"]), "");
  result = run(f, "finalize");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(f.git(["rev-parse", "v1.0.1"]), f.merge);
  assert.equal(run(f, "finalize").status, 0);
  const state = JSON.parse(await readFile(f.statePath, "utf8"));
  const creates = state.calls.filter(
    (args: string[]) => args[0] === "release" && args[1] === "create",
  );
  assert.equal(creates.length, 1);
  assert.equal(
    creates[0][creates[0].indexOf("--notes") + 1],
    "- Release changes",
  );
  assert.equal(creates[0].includes("--generate-notes"), false);
  f.git(["tag", "-f", "v1.0.1", `${f.merge}^1`]);
  result = run(f, "finalize");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /different commit/);
});

test("normal retry releases a SHA that the live deployment already serves", async (t) => {
  const f = await fixture(t);
  await updateApi(f, { alias: "dpl_failed_run", baselineSha: f.merge });
  const env = {
    GITHUB_EVENT_NAME: "workflow_dispatch",
    RELEASE_MODE: "normal-retry",
    RELEASE_PR_NUMBER: "1",
    CONTROLLER_SHA: f.merge,
  };
  const authorized = run(f, "authorize-retry", env);
  assert.equal(authorized.status, 0, authorized.stderr);
  const bound = {
    ...env,
    RELEASE_AUTHORIZATION: JSON.stringify(
      JSON.parse(authorized.stdout).authorization,
    ),
  };
  for (const action of ["stage", "promote", "finalize"]) {
    const result = run(f, action, bound);
    assert.equal(result.status, 0, result.stderr);
  }
  assert.equal(f.git(["rev-parse", "v1.0.1"]), f.merge);
});

test("finalize reports git's push error when the tag cannot be pushed", async (t) => {
  const f = await fixture(t);
  await prepareFinalRelease(f);
  const hook = path.join(f.remote, "hooks", "pre-receive");
  await writeFile(
    hook,
    "#!/bin/sh\necho 'tag push rejected by test hook' >&2\nexit 1\n",
  );
  await chmod(hook, 0o755);
  const result = run(f, "finalize");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /git push failed: [\s\S]*rejected by test hook/);
});

test("finalize succeeds when the tag push loses a race but the tag is at the promoted SHA", async (t) => {
  const f = await fixture(t);
  await prepareFinalRelease(f);
  const hook = path.join(f.remote, "hooks", "pre-receive");
  await writeFile(
    hook,
    `#!/bin/sh\nenv -u GIT_QUARANTINE_PATH git update-ref refs/tags/v1.0.1 ${f.merge}\necho 'lost the race' >&2\nexit 1\n`,
  );
  await chmod(hook, 0o755);
  const result = run(f, "finalize");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    f.git(["ls-remote", "origin", "refs/tags/v1.0.1"]).split("\t")[0],
    f.merge,
  );
});

async function finalizeRelease(f: Fixture) {
  await prepareFinalRelease(f);
  const result = run(f, "finalize");
  assert.equal(result.status, 0, result.stderr);
  const state = JSON.parse(await readFile(f.statePath, "utf8"));
  return state.calls.find(
    (args: string[]) => args[0] === "release" && args[1] === "create",
  );
}

test("finalize without changelog notes falls back to generated notes only", async (t) => {
  const create = await finalizeRelease(
    await fixture(t, { changelogEntry: false }),
  );
  assert.equal(create.includes("--notes"), false);
  assert.equal(create.includes("--generate-notes"), true);
});
