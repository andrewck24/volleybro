import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";
import { runInNewContext } from "node:vm";
import { parse } from "yaml";

function evaluateActionsExpression(expression, context) {
  return runInNewContext(expression.replace(/^\$\{\{(.*)\}\}$/s, "$1"), {
    ...context,
  });
}

function interpolateActionsTemplate(template, context) {
  return template.replace(/\$\{\{(.*?)\}\}/g, (_, expression) =>
    evaluateActionsExpression(expression, context),
  );
}

const loadWorkflow = (name) =>
  parse(readFileSync(`.github/workflows/${name}.yml`, "utf8"));
const ci = loadWorkflow("ci");
const metadata = loadWorkflow("pr-metadata");

test("workflow test shards cover release controls", (t) => {
  const { steps } = ci.jobs["workflow-tests"];
  const shardRun = steps.find(({ run }) => run?.includes("matrix.shard")).run;
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const cwd = mkdtempSync(join(tmpdir(), "workflow-test-shard-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const tests = join(cwd, "scripts", "__tests__");
  mkdirSync(tests, { recursive: true });
  const byShard = [
    [
      "release-controls-promotion.test.ts",
      "release-controls-trust-path.test.ts",
    ],
    [
      "release-controls-gates.test.ts",
      "unrelated.test.js",
      "unrelated.test.ts",
    ],
  ];
  for (const file of byShard.flat())
    writeFileSync(
      join(tests, file),
      `require("node:fs").appendFileSync("ran", ${JSON.stringify(`${file}\n`)});\n`,
    );
  for (const [index, names] of byShard.entries()) {
    writeFileSync(join(cwd, "ran"), "");
    const run = spawnSync(
      "bash",
      [
        "-ec",
        interpolateActionsTemplate(shardRun, {
          matrix: { shard: index + 1 },
        }),
      ],
      { cwd, encoding: "utf8", env },
    );
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.deepEqual(
      readFileSync(join(cwd, "ran"), "utf8").trim().split("\n").sort(),
      names.sort(),
    );
  }
});
test("PR edits trigger only the separate metadata workflow", () => {
  assert.equal(ci.on.pull_request.types.includes("edited"), false);
  assert.equal(metadata.on.pull_request.types.includes("edited"), true);

  const github = {
    event: { pull_request: { number: 42 } },
  };
  assert.notEqual(
    interpolateActionsTemplate(ci.concurrency.group, {
      github: { ...github, workflow: ci.name },
      inputs: { source: "" },
    }),
    interpolateActionsTemplate(metadata.concurrency.group, { github }),
  );
});

test("opening, reopening or pushing to a PR still triggers both checks", () => {
  for (const action of ["opened", "reopened", "synchronize"]) {
    assert.ok(ci.on.pull_request.types.includes(action), action);
    assert.ok(metadata.on.pull_request.types.includes(action), action);
  }
  assert.ok(Object.values(ci.jobs).some(({ name }) => name === "Verify"));
  assert.ok(
    Object.values(metadata.jobs).some(({ name }) => name === "PR metadata"),
  );
});

test("Verify's job condition stops it on workflow cancellation", () => {
  assert.equal(ci.concurrency["cancel-in-progress"], true);
  assert.equal(
    evaluateActionsExpression(ci.jobs.verify.if, {
      always: () => true,
      cancelled: () => true,
    }),
    false,
  );
});

test("Verify reports dependency results in a running workflow", () => {
  const verify = ci.jobs.verify;
  assert.equal(
    evaluateActionsExpression(verify.if, {
      always: () => true,
      cancelled: () => false,
    }),
    true,
  );

  const { env: expressions, run } = verify.steps[0];
  for (const [
    label,
    overrides,
    status,
    source = "",
    event = "pull_request",
  ] of [
    ["all jobs succeed", {}, 0],
    ["static fails", { static: "failure" }, 1],
    ["source identity fails", { "source-identity": "failure" }, 1],
    ["blueprint is cancelled", { blueprint: "cancelled" }, 1],
    ["test is skipped", { test: "skipped" }, 1],
    ["integration is skipped", { integration: "skipped" }, 1],
    [
      "workflow tests are skipped without a source",
      { "workflow-tests": "skipped" },
      1,
    ],
    [
      "workflow tests are skipped with a source",
      { "workflow-tests": "skipped" },
      0,
      "source-sha",
      "workflow_dispatch",
    ],
    ["commitlint is skipped on a PR", { commitlint: "skipped" }, 1],
    ["commitlint is skipped on push", { commitlint: "skipped" }, 0, "", "push"],
  ]) {
    const needs = Object.fromEntries(
      verify.needs.map((job) => [job, { result: overrides[job] ?? "success" }]),
    );
    const context = {
      needs,
      results: Object.values(needs).map(({ result }) => result),
      join: (items, separator) => items.join(separator),
      inputs: { source },
      github: { event_name: event },
    };
    const env = Object.fromEntries(
      Object.entries(expressions).map(([key, value]) => [
        key,
        interpolateActionsTemplate(
          value.replaceAll("needs.*.result", "results"),
          context,
        ),
      ]),
    );
    const result = spawnSync("bash", ["-ec", run], { env, encoding: "utf8" });
    assert.ifError(result.error);
    assert.equal(result.status, status, `${label}: ${result.stderr}`);
  }
});

function createHistory() {
  const directory = mkdtempSync(join(tmpdir(), "pr-metadata-history-"));
  after(() => rmSync(directory, { recursive: true, force: true }));
  const gitDir = join(directory, ".git");
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
  );
  const git = (...args) =>
    execFileSync(
      "git",
      ["-c", "user.name=test", "-c", "user.email=test@example.com", ...args],
      { cwd: directory, env, encoding: "utf8" },
    ).trim();
  git("init", "--quiet");
  const tree = git("write-tree");
  const base = git("commit-tree", tree, "-m", "base");
  const head = git("commit-tree", tree, "-p", base, "-m", "head");
  git("update-ref", "refs/heads/base-tip", base);
  git("update-ref", "refs/heads/current-head", head);
  git("update-ref", "refs/heads/fresh-head", head);
  return { gitDir, base, head };
}

const history = createHistory();

function runMetadata(t, eventOverrides, githubState = {}) {
  const directory = mkdtempSync(join(tmpdir(), "pr-metadata-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const eventPath = join(directory, "event.json");
  const event = {
    action: "edited",
    changes: {},
    ...eventOverrides,
    pull_request: {
      node_id: "pr-id",
      base: { sha: "base-tip" },
      head: { sha: "current-head", ref: "ci/update-workflow" },
      user: { login: "contributor" },
      title: "ci: update workflow",
      body: `Reviewed at ${history.head.slice(0, 7)}.\n\n## 摘要\n\n工作流程更新。`,
      ...eventOverrides.pull_request,
    },
  };
  writeFileSync(eventPath, JSON.stringify(event));
  writeFileSync(
    join(directory, "gh"),
    `#!/usr/bin/env node
const args = process.argv.slice(2);
const { retargetedAt, runs = [] } = JSON.parse(process.env.METADATA_GITHUB_STATE);
if (args[1] === "graphql") {
  console.log(retargetedAt ?? "");
} else if (args.includes("repos/example/volleybro/actions/workflows/ci.yml/runs")) {
  const filters = new URLSearchParams(args.filter((_, index) => args[index - 1] === "-f").join("&"));
  const count = runs.filter(({ head, createdAt }) =>
    filters.get("event") === "pull_request" &&
    head === filters.get("head_sha") &&
    "<=" + createdAt <= filters.get("created")
  ).length;
  console.log(count);
} else {
  process.exitCode = 2;
}
`,
    { mode: 0o755 },
  );

  const job = Object.values(metadata.jobs).find(
    ({ name }) => name === "PR metadata",
  );
  const validationSteps = job.steps.filter(
    ({ run }) => run && !/^pnpm install(?:\s|$)/.test(run.trimStart()),
  );
  const failures = [];
  for (const step of validationSteps) {
    const env = Object.fromEntries(
      Object.entries(step.env ?? {}).map(([key, value]) => [
        key,
        interpolateActionsTemplate(value, {
          github: { event, token: "" },
          vars: { RELEASE_BOT_LOGIN: "" },
        }),
      ]),
    );
    const result = spawnSync("bash", ["-ec", step.run], {
      env: {
        ...process.env,
        ...env,
        PATH: `${directory}:${process.env.PATH}`,
        GIT_DIR: history.gitDir,
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_REPOSITORY: "example/volleybro",
        METADATA_GITHUB_STATE: JSON.stringify(githubState),
      },
      encoding: "utf8",
    });
    assert.ifError(result.error);
    if (result.status !== 0) failures.push(result);
  }
  return failures;
}

test("PR metadata rejects an invalid title from the event payload", (t) => {
  const failures = runMetadata(t, {
    changes: { title: { from: "Previous title" } },
    pull_request: { title: "invalid title" },
  });
  assert.equal(failures.length, 1);
  assert.equal(failures[0].status, 1);
  assert.match(failures[0].stdout + failures[0].stderr, /type-empty/);
});

test("PR metadata rejects a description naming no commit of the pull request", (t) => {
  const failures = runMetadata(t, {
    pull_request: {
      body: `Base ${history.base}.\n\n## 摘要\n\n工作流程更新。`,
    },
  });
  assert.equal(failures.length, 1);
  assert.match(failures[0].stderr, /Name the reviewed commit/);
});

const retargetedAt = "2026-11-21T12:00:00Z";
const runs = [
  { head: "current-head", createdAt: retargetedAt },
  { head: "fresh-head", createdAt: "2026-11-21T12:01:00Z" },
];

test("a base edit rejects same-head CI evidence even before the timeline reports the change", (t) => {
  const failures = runMetadata(
    t,
    {
      changes: { base: { ref: { from: "old-base" } } },
      pull_request: { updated_at: retargetedAt },
    },
    { runs },
  );
  assert.equal(failures.length, 1);
  assert.match(
    failures[0].stderr,
    /Push a new commit after changing the base branch/,
  );
});

test("a later body edit still rejects CI evidence predating a base change", (t) => {
  const failures = runMetadata(
    t,
    { changes: { body: { from: "Previous description" } } },
    { retargetedAt, runs },
  );
  assert.equal(failures.length, 1);
  assert.match(
    failures[0].stderr,
    /Push a new commit after changing the base branch/,
  );
});

test("metadata edits pass on a head first verified after a base change", (t) => {
  const failures = runMetadata(
    t,
    {
      changes: { body: { from: "Previous description" } },
      pull_request: { head: { sha: "fresh-head", ref: "ci/update-workflow" } },
    },
    { retargetedAt, runs },
  );
  assert.deepEqual(failures, []);
});
