import assert from "node:assert/strict";
import { readFile, writeFile, chmod } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import {
  fixture,
  JOB,
  run,
  updateApi,
  prepareAcceptedRelease,
  prepareFinalRelease,
  outputsOf,
  type Fixture,
  type GitHubJob,
} from "./support/release-controls-fixture.ts";

test("promotion blocks stale baselines and pending candidates before calling Vercel", async (t) => {
  const f = await fixture(t);
  const { accepted } = await prepareAcceptedRelease(f);
  const env = { RELEASE_STATE_FILE: accepted };
  let result = run(f, "promote", { ...env, RELEASE_SHA: f.head });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Release state SHA mismatch/);
  await updateApi(f, { alias: "dpl_other" });
  result = run(f, "promote", env);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /baseline changed/);
  await updateApi(f, { alias: "dpl_base", readiness: "BUILDING" });
  assert.notEqual(run(f, "promote", env).status, 0);
  let state = JSON.parse(await readFile(f.statePath, "utf8"));
  assert.equal(
    state.calls.some((args: string[]) =>
      args.includes("/v10/projects/test/promote/dpl_cand"),
    ),
    false,
  );
  await updateApi(f, { readiness: "READY" });
  await writeFile(f.env.GITHUB_OUTPUT, "");
  result = run(f, "promote", env);
  assert.equal(result.status, 0, result.stderr);
  state = JSON.parse(await readFile(f.statePath, "utf8"));
  assert.equal(state.alias, "dpl_cand");
  const outputs = await outputsOf(f);
  assert.equal(outputs.production_deployment_id, "dpl_cand");
  assert.equal(outputs.production_sha, f.merge);
  for (const mutationStatus of [403, 404]) {
    await updateApi(f, { alias: "dpl_base", mutationStatus });
    const denied = run(f, "promote", env);
    assert.notEqual(denied.status, 0);
    assert.match(denied.stderr, /Vercel API (403|404)/);
  }
  await updateApi(f, { alias: "dpl_base", mutationStatus: 0, delayPolls: 2 });
  assert.equal(run(f, "promote", env).status, 0);
  await updateApi(f, { alias: "dpl_base", neverTransition: true });
  const queued = run(f, "promote", env);
  assert.notEqual(queued.status, 0);
  assert.match(queued.stderr, /not confirmed/);
});

test("finalize tags only the promoted exact SHA and repeats without duplicate Release", async (t) => {
  const f = await fixture(t);
  const { finalState } = await prepareFinalRelease(f);
  const env = { RELEASE_STATE_FILE: finalState };
  let result = run(f, "finalize", env);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, new RegExp(JOB.qa));
  const withProduction = JSON.parse(await readFile(f.statePath, "utf8"));
  await updateApi(f, {
    jobs: {
      ...withProduction.jobs,
      9: withProduction.jobs[9].map((job: GitHubJob) =>
        job.id === 504
          ? { ...job, status: "completed", conclusion: "success" }
          : job,
      ),
    },
  });
  result = run(f, "finalize", env);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(f.git(["rev-parse", "v1.0.1"]), f.merge);
  assert.equal(run(f, "finalize", env).status, 0);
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
  result = run(f, "finalize", env);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /different commit/);
});

test("finalize reports git's push error when the tag cannot be pushed", async (t) => {
  const f = await fixture(t);
  const { finalState } = await prepareFinalRelease(f);
  const withProduction = JSON.parse(await readFile(f.statePath, "utf8"));
  await updateApi(f, {
    jobs: {
      ...withProduction.jobs,
      9: withProduction.jobs[9].map((job: GitHubJob) =>
        job.id === 504
          ? { ...job, status: "completed", conclusion: "success" }
          : job,
      ),
    },
  });
  const hook = path.join(f.remote, "hooks", "pre-receive");
  await writeFile(
    hook,
    "#!/bin/sh\necho 'tag push rejected by test hook' >&2\nexit 1\n",
  );
  await chmod(hook, 0o755);
  const result = run(f, "finalize", { RELEASE_STATE_FILE: finalState });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /git push failed: [\s\S]*rejected by test hook/);
});

test("finalize succeeds when the tag push loses a race but the tag is at the promoted SHA", async (t) => {
  const f = await fixture(t);
  const { finalState } = await prepareFinalRelease(f);
  const withProduction = JSON.parse(await readFile(f.statePath, "utf8"));
  await updateApi(f, {
    jobs: {
      ...withProduction.jobs,
      9: withProduction.jobs[9].map((job: GitHubJob) =>
        job.id === 504
          ? { ...job, status: "completed", conclusion: "success" }
          : job,
      ),
    },
  });
  const hook = path.join(f.remote, "hooks", "pre-receive");
  await writeFile(
    hook,
    `#!/bin/sh\nenv -u GIT_QUARANTINE_PATH git update-ref refs/tags/v1.0.1 ${f.merge}\necho 'lost the race' >&2\nexit 1\n`,
  );
  await chmod(hook, 0o755);
  const result = run(f, "finalize", { RELEASE_STATE_FILE: finalState });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    f.git(["ls-remote", "origin", "refs/tags/v1.0.1"]).split("\t")[0],
    f.merge,
  );
});

async function finalizeRelease(f: Fixture) {
  const { finalState } = await prepareFinalRelease(f);
  const env = { RELEASE_STATE_FILE: finalState };
  const withProduction = JSON.parse(await readFile(f.statePath, "utf8"));
  await updateApi(f, {
    jobs: {
      ...withProduction.jobs,
      9: withProduction.jobs[9].map((job: GitHubJob) =>
        job.id === 504
          ? { ...job, status: "completed", conclusion: "success" }
          : job,
      ),
    },
  });
  const result = run(f, "finalize", env);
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
