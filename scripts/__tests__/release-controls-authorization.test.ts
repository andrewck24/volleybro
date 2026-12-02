import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import {
  fixture,
  run,
  updateApi,
  ciScopeJob,
  JOB,
  isProducerStep,
  producerStep,
  sourceTreeStep,
  prepareAcceptedRelease,
  type Fixture,
  type GitHubJob,
  type GitHubStep,
} from "../../test/support/release-controls-fixture.ts";

function hotfixAuthorization(
  f: Fixture,
  current: { checks: object[]; statuses: object[] },
) {
  return {
    pr: {
      number: 2,
      state: "open",
      merged: false,
      draft: false,
      title: "fix: repair production",
      base: {
        ref: "main",
        sha: f.merge,
        repo: { full_name: "owner/repo" },
      },
      head: {
        ref: "hotfix/urgent",
        sha: f.hotfix,
        repo: { full_name: "owner/repo" },
      },
    },
    checks: [
      {
        ...current.checks[0],
        head_sha: f.hotfix,
      },
    ],
    statuses: [
      {
        ...current.statuses[0],
        url: `https://api.github.com/repos/owner/repo/statuses/${f.hotfix}`,
      },
    ],
    alias: "dpl_base",
    baselineSha: f.deployed,
  };
}

test("hotfix authorization binds owner dispatch to an exact isolated PR without human approval", async (t) => {
  const f = await fixture(t);
  const current = JSON.parse(await readFile(f.statePath, "utf8"));
  const valid = { ...current, ...hotfixAuthorization(f, current) };
  await writeFile(f.statePath, JSON.stringify(valid));
  const env = {
    HOTFIX_PR_NUMBER: "2",
    RELEASE_SHA: f.hotfix,
    RELEASE_OWNER_LOGIN: "release-owner",
    GITHUB_ACTOR: "release-owner",
    GITHUB_TRIGGERING_ACTOR: "release-owner",
    GITHUB_EVENT_NAME: "workflow_dispatch",
    GITHUB_REF: "refs/heads/main",
  };
  let result = run(f, "authorize-hotfix", env);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).authorization, {
    owner: "release-owner",
    runId: "9",
    pullRequest: "2",
    sha: f.hotfix,
    mode: "hotfix",
  });

  const failures: {
    name: string;
    env?: Record<string, string | undefined>;
    state?: Record<string, unknown>;
    reason: RegExp;
  }[] = [
    {
      name: "wrong explicit SHA",
      env: { ...env, RELEASE_SHA: f.head },
      reason: /exact authorized SHA/,
    },
    ...[
      ["missing owner", "RELEASE_OWNER_LOGIN", ""],
      ["outsider dispatch", "GITHUB_ACTOR", "outsider"],
      ["outsider rerun", "GITHUB_TRIGGERING_ACTOR", "outsider"],
      ["missing rerun actor", "GITHUB_TRIGGERING_ACTOR", ""],
      ["untrusted ref", "GITHUB_REF", "refs/heads/hotfix/urgent"],
      ["wrong event", "GITHUB_EVENT_NAME", "push"],
    ].map(([name, key, value]) => ({
      name: name!,
      env: { ...env, [key!]: value },
      reason: /Missing required environment value|release owner dispatch/,
    })),
    {
      name: "fork head",
      state: {
        pr: {
          ...valid.pr,
          head: {
            ...valid.pr.head,
            repo: { full_name: "outside/repo" },
          },
        },
      },
      reason: /same-repository hotfix/,
    },
    {
      name: "closed PR",
      state: { pr: { ...valid.pr, state: "closed" } },
      reason: /remain open, unmerged/,
    },
    {
      name: "draft PR",
      state: { pr: { ...valid.pr, draft: true } },
      reason: /remain open, unmerged/,
    },
    {
      name: "merged PR",
      state: { pr: { ...valid.pr, merged: true } },
      reason: /remain open, unmerged/,
    },
    {
      name: "non-hotfix branch",
      state: {
        pr: { ...valid.pr, head: { ...valid.pr.head, ref: "feat/repair" } },
      },
      reason: /same-repository hotfix/,
    },
    {
      name: "check from wrong SHA",
      state: { checks: [{ ...valid.checks[0], head_sha: f.merge }] },
      reason: /Latest Verify check/,
    },
    {
      name: "newer failed check",
      state: {
        checks: [
          ...valid.checks,
          {
            ...valid.checks[0],
            conclusion: "failure",
            started_at: "2026-10-02T00:00:00Z",
          },
        ],
      },
      reason: /Latest Verify check/,
    },
    {
      name: "review environment without required reviewers",
      state: { environment: { protection_rules: [] } },
      reason: /no required reviewers/,
    },
    {
      name: "repair from wrong deployed base",
      state: { baselineSha: f.head },
      reason: /does not descend from the deployed production source/,
    },
    {
      name: "head includes unreleased integration history",
      env: { ...env, RELEASE_SHA: f.merge },
      state: {
        pr: { ...valid.pr, head: { ...valid.pr.head, sha: f.merge } },
        checks: [{ ...valid.checks[0], head_sha: f.merge }],
        statuses: [
          {
            ...valid.statuses[0],
            url: `https://api.github.com/repos/owner/repo/statuses/${f.merge}`,
          },
        ],
      },
      reason: /unreleased integration history/,
    },
  ];
  for (const failure of failures) {
    await writeFile(
      f.statePath,
      JSON.stringify({ ...valid, ...(failure.state || {}) }),
    );
    result = run(f, "authorize-hotfix", failure.env || env);
    assert.notEqual(result.status, 0, failure.name);
    assert.match(result.stderr, failure.reason, failure.name);
  }
  await writeFile(f.statePath, JSON.stringify(valid));
  f.git(["push", "--force", "origin", `${f.merge}:refs/tags/v1.0.0`]);
  result = run(f, "authorize-hotfix", env);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /v1\.0\.0 already points at a different commit/);
});

test("hotfix state rejects partial reruns by another actor before any release write", async (t) => {
  const f = await fixture(t, {
    hotfixPath: "docs/repair.md",
    hotfixDependency: "1.0.0",
  });
  const current = JSON.parse(await readFile(f.statePath, "utf8"));
  await updateApi(f, hotfixAuthorization(f, current));
  const env = {
    HOTFIX_PR_NUMBER: "2",
    RELEASE_SHA: f.hotfix,
    RELEASE_MODE: "hotfix",
    GITHUB_EVENT_NAME: "workflow_dispatch",
  };
  const authorized = run(f, "authorize-hotfix", env);
  assert.equal(authorized.status, 0, authorized.stderr);
  const authorization = JSON.parse(authorized.stdout).authorization;
  f.git(["checkout", f.hotfix]);
  const missing = run(f, "stage", env);
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /authorization does not match/);
  assert.deepEqual(JSON.parse(await readFile(f.statePath, "utf8")).calls, []);
  const staged = run(f, "stage", {
    ...env,
    RELEASE_AUTHORIZATION: JSON.stringify(authorization),
  });
  assert.equal(staged.status, 0, staged.stderr);
  const state = JSON.parse(await readFile(f.env.RELEASE_STATE_FILE, "utf8"));
  assert.deepEqual(state.authorization, authorization);
  const calls = JSON.parse(await readFile(f.statePath, "utf8")).calls;
  for (const action of [
    "record-recovery-evidence",
    "promote",
    "rollback-if-compatible",
    "finalize",
    "merge-back",
  ]) {
    const denied = run(f, action, {
      ...env,
      GITHUB_TRIGGERING_ACTOR: "outsider",
    });
    assert.notEqual(denied.status, 0, action);
    assert.match(denied.stderr, /release owner dispatch/);
    assert.deepEqual(
      JSON.parse(await readFile(f.statePath, "utf8")).calls,
      calls,
    );
  }
  const { accepted } = await prepareAcceptedRelease(f, {
    env,
    staged: true,
  });
  const promoted = run(f, "promote", {
    ...env,
    RELEASE_STATE_FILE: accepted,
  });
  assert.equal(promoted.status, 0, promoted.stderr);
});

test("source QA reuses successful PR CI on equal full trees, not equal commit SHAs", async (t) => {
  const f = await fixture(t);
  assert.equal(run(f, "stage").status, 0);
  await writeFile(f.env.GITHUB_OUTPUT, "");
  const api = JSON.parse(await readFile(f.statePath, "utf8"));
  const ciRun = {
    id: 77,
    path: ".github/workflows/ci.yml@refs/heads/main",
    workflow_id: 42,
    event: "pull_request",
    head_sha: f.head,
    run_attempt: 1,
    status: "completed",
    conclusion: "failure",
    repository: { id: 101, full_name: "owner/repo" },
    head_repository: { id: 101, full_name: "owner/repo" },
  };
  await updateApi(f, {
    ciRuns: [ciRun],
    runs: { ...api.runs, 77: ciRun },
    jobs: {
      ...api.jobs,
      77: [
        ciScopeJob(f.git, 601, JOB.unit, f.head),
        ciScopeJob(f.git, 602, JOB.integration, f.head),
      ],
    },
  });
  let result = run(f, "record-source-qa");
  assert.equal(result.status, 0, result.stderr);
  const receipt = JSON.parse(await readFile(f.env.RELEASE_STATE_FILE, "utf8"));
  assert.equal(receipt.sourceQA.scopes.unit.kind, "ci-reuse");
  assert.equal(receipt.sourceQA.scopes.integration.kind, "ci-reuse");

  const deployedTree = f.git(["rev-parse", `${f.deployed}^{tree}`]);
  const mergeTree = f.git(["rev-parse", `${f.merge}^{tree}`]);
  for (const [marker, producer] of [
    [sourceTreeStep(mergeTree, f.deployed), f.deployed],
    [sourceTreeStep(deployedTree, f.deployed), f.deployed],
  ]) {
    const current = JSON.parse(await readFile(f.statePath, "utf8"));
    await updateApi(f, {
      jobs: {
        ...current.jobs,
        77: current.jobs[77].map((job: GitHubJob) => ({
          ...job,
          steps: [producerStep(producer!), marker].map((name) => ({
            name,
            status: "completed",
            conclusion: "success",
          })),
        })),
      },
    });
    const denied = run(f, "record-source-qa");
    assert.notEqual(denied.status, 0);
    assert.match(denied.stderr, /content or producer workflow is not trusted/);
  }
  const valid = JSON.parse(await readFile(f.statePath, "utf8"));
  await updateApi(f, {
    jobs: {
      ...valid.jobs,
      77: [JOB.unit, JOB.integration].map((name, index) =>
        ciScopeJob(f.git, 601 + index, name, f.head),
      ),
    },
  });

  const untrusted = JSON.parse(await readFile(f.statePath, "utf8"));
  await updateApi(f, {
    workflowBlobs: { ...untrusted.workflowBlobs, [f.head]: "b".repeat(40) },
  });
  await writeFile(f.env.GITHUB_OUTPUT, "");
  result = run(f, "record-source-qa");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /trusted CI evidence/);
});

test("source QA fails when unit or integration CI evidence is missing", async (t) => {
  const f = await fixture(t);
  assert.equal(run(f, "stage").status, 0);
  const api = JSON.parse(await readFile(f.statePath, "utf8"));
  for (const missing of [JOB.unit, JOB.integration]) {
    await updateApi(f, {
      jobs: {
        ...api.jobs,
        77: api.jobs[77].filter((job: GitHubJob) => job.name !== missing),
      },
    });
    const denied = run(f, "record-source-qa");
    assert.notEqual(denied.status, 0, missing);
    assert.match(denied.stderr, /trusted CI evidence/);
  }
});

test("source QA surfaces a CI API failure instead of asking for CI again", async (t) => {
  const f = await fixture(t);
  assert.equal(run(f, "stage").status, 0);
  for (const failRoute of ["actions/workflows/ci.yml/runs?", "/jobs?"]) {
    await updateApi(f, { failRoute });
    const result = run(f, "record-source-qa");
    assert.notEqual(result.status, 0, failRoute);
    assert.match(result.stderr, /simulated GitHub API outage/, failRoute);
    assert.doesNotMatch(result.stderr, /complete CI/, failRoute);
  }
});

test("source QA skips an untrusted CI run and still accepts the trusted one", async (t) => {
  const f = await fixture(t);
  assert.equal(run(f, "stage").status, 0);
  const api = JSON.parse(await readFile(f.statePath, "utf8"));
  const foreignRun = {
    id: 78,
    path: ".github/workflows/ci.yml@refs/heads/main",
    workflow_id: 42,
    event: "pull_request",
    head_sha: f.head,
    run_attempt: 1,
    status: "completed",
    conclusion: "success",
    repository: { id: 999, full_name: "outsider/repo" },
    head_repository: { id: 999, full_name: "outsider/repo" },
  };
  const trustedRun = {
    ...foreignRun,
    id: 77,
    repository: { id: 101, full_name: "owner/repo" },
    head_repository: { id: 101, full_name: "owner/repo" },
  };
  await updateApi(f, {
    ciRuns: [foreignRun, trustedRun],
    runs: { ...api.runs, 77: trustedRun, 78: foreignRun },
    jobs: {
      ...api.jobs,
      77: [
        ciScopeJob(f.git, 601, JOB.unit, f.head),
        ciScopeJob(f.git, 602, JOB.integration, f.head),
      ],
    },
  });
  const result = run(f, "record-source-qa");
  assert.equal(result.status, 0, result.stderr);
  const state = JSON.parse(await readFile(f.env.RELEASE_STATE_FILE, "utf8"));
  assert.equal(state.sourceQA.scopes.unit.workflowId, "42");
  assert.equal(state.sourceQA.scopes.unit.producerRunId, "77");
});

test("owner CI correction proves an unchanged old application tree with the trusted new workflow", async (t) => {
  const f = await fixture(t);
  assert.equal(run(f, "stage").status, 0);
  const api = JSON.parse(await readFile(f.statePath, "utf8"));
  const ciRun = {
    ...api.runs[77],
    head_sha: f.deployed,
    head_branch: "main",
    actor: { login: "release-owner" },
    triggering_actor: { login: "release-owner" },
  };
  const jobs = api.jobs[77].map((job: GitHubJob) => ({
    ...job,
    steps: job.steps!.map((step: GitHubStep) =>
      isProducerStep(step) ? { ...step, name: producerStep(f.deployed) } : step,
    ),
  }));
  await updateApi(f, {
    ciRuns: [ciRun],
    runs: { ...api.runs, 77: ciRun },
    jobs: { ...api.jobs, 77: jobs },
    workflowBlobs: { ...api.workflowBlobs, [f.merge]: "b".repeat(40) },
  });
  const staged = await readFile(f.env.RELEASE_STATE_FILE, "utf8");
  let result = run(f, "record-source-qa");
  assert.equal(result.status, 0, result.stderr);
  const state = JSON.parse(await readFile(f.env.RELEASE_STATE_FILE, "utf8"));
  assert.equal(state.sha, f.merge);
  assert.equal(state.sourceQA.scopes.unit.testedSha, f.merge);
  assert.equal(state.sourceQA.scopes.unit.producerSha, f.deployed);
  for (const invalid of [
    { ...ciRun, head_branch: "foreign" },
    { ...ciRun, triggering_actor: { login: "outsider" } },
  ]) {
    await updateApi(f, {
      ciRuns: [invalid],
      runs: { ...api.runs, 77: invalid },
    });
    await writeFile(f.env.RELEASE_STATE_FILE, staged);
    result = run(f, "record-source-qa");
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /owner-dispatched/);
  }
});

test("hotfix authorization rejects a non-patch version", async (t) => {
  const f = await fixture(t);
  const current = JSON.parse(await readFile(f.statePath, "utf8"));
  f.git(["checkout", "-b", "hotfix/wrong-version", f.deployed]);
  await writeFile(
    path.join(f.repo, "package.json"),
    `${JSON.stringify({ name: "fixture", version: "1.1.0" }, null, 2)}\n`,
  );
  await writeFile(
    path.join(f.repo, "CHANGELOG.md"),
    "# Changes\n\n## [1.1.0]\n\n- Wrong bump\n",
  );
  f.git(["add", "package.json", "CHANGELOG.md"]);
  f.git(["commit", "-m", "wrong version"]);
  const wrong = f.git(["rev-parse", "HEAD"]);
  f.git(["checkout", "main"]);
  const state = hotfixAuthorization(f, current);
  state.pr = {
    ...state.pr,
    head: { ...state.pr.head, ref: "hotfix/wrong-version", sha: wrong },
  };
  state.checks = [{ ...state.checks[0], head_sha: wrong }];
  state.statuses = [
    {
      ...state.statuses[0],
      url: `https://api.github.com/repos/owner/repo/statuses/${wrong}`,
    },
  ];
  await updateApi(f, state);
  const result = run(f, "authorize-hotfix", {
    HOTFIX_PR_NUMBER: "2",
    RELEASE_SHA: wrong,
    GITHUB_EVENT_NAME: "workflow_dispatch",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /one patch above/);
});

test("authorize validates the real PR, exact check sources and metadata through CLI", async (t) => {
  const f = await fixture(t);
  const valid = run(f, "authorize");
  assert.equal(valid.status, 0, valid.stderr);
  const original = JSON.parse(await readFile(f.statePath, "utf8"));
  const sourceFailure = /Latest Verify check/;
  const statusFailure = /Latest Vercel commit status/;
  const metadata = {
    ...original.checks[0],
    name: "PR metadata",
    status: "in_progress",
    conclusion: null,
    started_at: "2026-10-02T00:00:00Z",
  };
  await updateApi(f, { ...original, checks: [...original.checks, metadata] });
  const withMetadataEdit = run(f, "authorize");
  assert.equal(withMetadataEdit.status, 0, withMetadataEdit.stderr);

  const checkCases: [unknown[], RegExp][] = [
    [
      [{ ...metadata, status: "completed", conclusion: "success" }],
      sourceFailure,
    ],
    [[{ ...original.checks[0], app: { id: 999 } }], sourceFailure],
    [[{ ...original.checks[0], head_sha: f.merge }], sourceFailure],
    ...["failure", "cancelled"].map((conclusion): [unknown[], RegExp] => [
      [
        ...original.checks,
        {
          ...original.checks[0],
          conclusion,
          started_at: "2026-10-02T00:00:00Z",
        },
      ],
      sourceFailure,
    ]),
  ];
  const statusCases = [
    [[{ ...original.statuses[0], context: "Vercel Preview Comments" }]],
    [[{ ...original.statuses[0], state: "pending" }]],
    [
      [
        {
          ...original.statuses[0],
          url: `https://api.github.com/repos/owner/repo/statuses/${f.merge}`,
        },
      ],
    ],
    [
      [
        {
          ...original.statuses[0],
          url: `https://api.github.com/repos/attacker/repo/statuses/${f.head}`,
        },
      ],
    ],
    [
      [
        ...original.statuses,
        {
          ...original.statuses[0],
          state: "failure",
          updated_at: "2026-10-02T00:00:00Z",
        },
      ],
    ],
  ];
  const rejected = async (
    override: Record<string, unknown>,
    reason: RegExp,
  ) => {
    await updateApi(f, { ...original, environment: undefined, ...override });
    const result = run(f, "authorize");
    assert.notEqual(result.status, 0, JSON.stringify(override));
    assert.match(result.stderr, reason, JSON.stringify(override));
  };
  for (const [checks, reason] of checkCases) await rejected({ checks }, reason);
  for (const [statuses] of [
    ...statusCases,
    [
      [
        {
          ...original.statuses[0],
          creator: { id: 1, login: "x", type: "User" },
        },
      ],
    ],
  ])
    await rejected({ statuses }, statusFailure);
  for (const [override, reason] of [
    [{ environment: { protection_rules: [] } }, /no required reviewers/],
    [
      { pr: { ...original.pr, user: { login: "impostor" } } },
      /author and same-repository/,
    ],
    [
      { pr: { ...original.pr, title: "release: something else" } },
      /title does not match/,
    ],
  ] as const)
    await rejected(override, reason);
  await updateApi(f, { ...original, environment: undefined });
  await writeFile(
    path.join(f.repo, "runtime.js"),
    "export const changed = true;\n",
  );
  f.git(["add", "runtime.js"]);
  f.git(["commit", "--amend", "--no-edit"]);
  const invalid = f.git(["rev-parse", "HEAD"]);
  const pr = { ...original.pr, merge_commit_sha: invalid };
  await updateApi(f, { pr });
  const result = run(f, "authorize", { GITHUB_SHA: invalid });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /non-metadata change/);
  const unversioned = await fixture(t, { changelogEntry: false });
  assert.match(
    run(unversioned, "authorize").stderr,
    /must change package versions and changelogs/,
  );
});

async function outputOf(f: Fixture) {
  return readFile(f.env.GITHUB_OUTPUT, "utf8").catch(() => "");
}

test("owner merge of the version PR authorizes the exact push SHA", async (t) => {
  const f = await fixture(t);
  const result = run(f, "authorize");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).sha, f.merge);
  assert.match(await outputOf(f), new RegExp(`^sha=${f.merge}$`, "m"));
});

test("a push that merged an ordinary PR ends without a release", async (t) => {
  const f = await fixture(t);
  const { pr } = JSON.parse(await readFile(f.statePath, "utf8"));
  for (const other of [
    { ...pr, head: { ...pr.head, ref: "hotfix-merge-back/1" } },
    { ...pr, head: { ...pr.head, repo: { full_name: "attacker/repo" } } },
  ]) {
    await writeFile(f.env.GITHUB_OUTPUT, "");
    await updateApi(f, {
      commitPulls: [{ ...other, merged_at: "2026-10-01" }],
    });
    const result = run(f, "authorize", { GITHUB_ACTOR: "someone-else" });
    assert.equal(result.status, 0, result.stderr);
    const output = await outputOf(f);
    assert.match(output, /^release=false$/m);
    assert.doesNotMatch(output, /sha=|release_authorization/);
  }
});

test("a merge commit with no matching merged PR cannot authorize and tells the owner to dispatch", async (t) => {
  const f = await fixture(t);
  const { pr } = JSON.parse(await readFile(f.statePath, "utf8"));
  for (const commitPulls of [
    [],
    [{ ...pr, merge_commit_sha: f.head, merged_at: "2026-10-01" }],
    [{ ...pr, merged_at: null }],
  ]) {
    await updateApi(f, { commitPulls, pullLookups: 0 });
    const result = run(f, "authorize");
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /normal-retry/);
    assert.doesNotMatch(await outputOf(f), /sha=|release=/);
    if (!commitPulls.length)
      assert.ok(
        JSON.parse(await readFile(f.statePath, "utf8")).pullLookups > 1,
      );
  }
});

test("a PR that GitHub has not indexed yet is found on a later lookup", async (t) => {
  const f = await fixture(t);
  await updateApi(f, { emptyLookups: 3 });
  const result = run(f, "authorize");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(await readFile(f.statePath, "utf8")).pullLookups, 4);
});

test("only the release owner's merge push on main starts a release", async (t) => {
  const f = await fixture(t);
  for (const [override, message] of [
    [{ GITHUB_ACTOR: "someone-else" }, /release owner's merge.*normal-retry/],
    [
      { GITHUB_TRIGGERING_ACTOR: "someone-else" },
      /release owner's merge.*normal-retry/,
    ],
    [{ GITHUB_EVENT_NAME: "workflow_dispatch" }, /only starts from a push/],
    [{ GITHUB_REF: "refs/heads/x" }, /only starts from a push/],
  ] as const) {
    const result = run(f, "authorize", override);
    assert.notEqual(result.status, 0, JSON.stringify(override));
    assert.match(result.stderr, message, JSON.stringify(override));
    assert.doesNotMatch(await outputOf(f), /sha=/);
  }
});

test("several merged PRs for one push fail instead of guessing", async (t) => {
  const f = await fixture(t);
  const { pr } = JSON.parse(await readFile(f.statePath, "utf8"));
  const merged = { ...pr, merged_at: "2026-10-01" };
  await updateApi(f, { commitPulls: [merged, { ...merged, number: 2 }] });
  const result = run(f, "authorize");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /more than one/i);
  assert.doesNotMatch(await outputOf(f), /sha=/);
});

test("a version PR that did not land as a merge commit fails before release on push and retry", async (t) => {
  const f = await fixture(t);
  const merged = { ...JSON.parse(await readFile(f.statePath, "utf8")).pr };
  await updateApi(f, { pr: { ...merged, merge_commit_sha: f.head } });
  for (const [action, env] of [
    ["authorize", { GITHUB_SHA: f.head }],
    [
      "authorize-retry",
      {
        GITHUB_EVENT_NAME: "workflow_dispatch",
        RELEASE_PR_NUMBER: "1",
        RELEASE_SHA: f.head,
        CONTROLLER_SHA: f.merge,
      },
    ],
  ] as const) {
    const result = run(f, action, env);
    assert.notEqual(result.status, 0, action);
    assert.match(result.stderr, /must land as a merge commit/, action);
  }
});

test("a version PR whose reported head is not the merge's second parent fails on push and retry", async (t) => {
  const f = await fixture(t);
  const current = JSON.parse(await readFile(f.statePath, "utf8"));
  const other = f.git(["rev-parse", `${f.merge}^1`]);
  await updateApi(f, {
    pr: { ...current.pr, head: { ...current.pr.head, sha: other } },
    checks: [{ ...current.checks[0], head_sha: other }],
    statuses: [
      {
        ...current.statuses[0],
        url: `https://api.github.com/repos/owner/repo/statuses/${other}`,
      },
    ],
  });
  for (const [action, env] of [
    ["authorize", {}],
    [
      "authorize-retry",
      {
        GITHUB_EVENT_NAME: "workflow_dispatch",
        RELEASE_PR_NUMBER: "1",
        RELEASE_SHA: f.merge,
        CONTROLLER_SHA: f.merge,
      },
    ],
  ] as const) {
    const result = run(f, action, env);
    assert.notEqual(result.status, 0, action);
    assert.match(
      result.stderr,
      new RegExp(`Version PR head ${other} is not the merge's second parent`),
      action,
    );
    assert.doesNotMatch(await outputOf(f), /sha=/, action);
  }
});

test("open version PR validation has no release authority and rejects a merged PR or fork head", async (t) => {
  const f = await fixture(t);
  const current = JSON.parse(await readFile(f.statePath, "utf8"));
  await updateApi(f, {
    pr: { ...current.pr, state: "open", merged: false },
    checks: [],
    statuses: [],
  });
  await writeFile(
    f.eventPath,
    JSON.stringify({ action: "opened", pull_request: { number: 1 } }),
  );
  assert.equal(run(f, "validate-version-pr").status, 0);
  assert.match(run(f, "authorize").stderr, /No merged pull request/);
  await updateApi(f, { pr: current.pr });
  assert.match(run(f, "validate-version-pr").stderr, /only accepts open PRs/);
  await updateApi(f, {
    pr: {
      ...current.pr,
      state: "open",
      merged: false,
      head: { ...current.pr.head, repo: { full_name: "foreign/repo" } },
    },
  });
  assert.match(
    run(f, "validate-version-pr").stderr,
    /author and same-repository head branch/,
  );
});
