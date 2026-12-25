import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

test("PR edits trigger only the separate metadata workflow", () => {
  assert.equal(ci.on.pull_request.types.includes("edited"), false);
  assert.equal(metadata.on.pull_request.types.includes("edited"), true);

  const github = {
    event: { pull_request: { number: 42 } },
  };
  assert.notEqual(
    interpolateActionsTemplate(ci.concurrency.group, {
      github: { ...github, workflow: ci.name },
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

const gated = ci.jobs.verify.needs;
const scopedJobs = ["workflow-tests", "blueprint"];

function runVerify({ results = {}, outputs, event = "pull_request" }) {
  const verify = ci.jobs.verify;
  const { env: expressions, run } = verify.steps[0];
  const needs = Object.fromEntries(
    verify.needs.map((job) => [job, { result: results[job] ?? "success" }]),
  );
  needs.scope.outputs = outputs ?? {
    "workflow-tests": "true",
    blueprint: "true",
  };
  const context = {
    needs,
    results: Object.values(needs)
      .map(({ result }) => result)
      .filter(Boolean),
    join: (items, separator) => items.join(separator),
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
  return result;
}

test("Verify waits for every other job and reports in a running workflow", () => {
  assert.deepEqual(
    [...gated].sort(),
    Object.keys(ci.jobs)
      .filter((job) => job !== "verify")
      .sort(),
  );
  assert.equal(
    evaluateActionsExpression(ci.jobs.verify.if, {
      always: () => true,
      cancelled: () => false,
    }),
    true,
  );
  assert.equal(runVerify({}).status, 0);
});

test("Verify fails on a needed job that failed, was cancelled, was skipped or is missing", () => {
  for (const job of gated) {
    for (const result of ["failure", "cancelled", "skipped", ""]) {
      assert.equal(
        runVerify({ results: { [job]: result } }).status,
        1,
        `${job} ${result || "missing"}`,
      );
    }
  }
});

test("Verify passes a scoped job only when its skip matches the scope decision", () => {
  for (const job of scopedJobs) {
    for (const [needed, result, status] of [
      ["true", "success", 0],
      ["false", "skipped", 0],
      ["true", "skipped", 1],
      ["true", "failure", 1],
      ["true", "cancelled", 1],
      ["true", "", 1],
      ["false", "success", 1],
      ["false", "", 1],
      ["", "skipped", 1],
      ["", "success", 1],
    ]) {
      const outputs = { "workflow-tests": "true", blueprint: "true" };
      outputs[job] = needed;
      assert.equal(
        runVerify({ results: { [job]: result }, outputs }).status,
        status,
        `${job} needed=${needed} ${result || "missing"}`,
      );
    }
  }
});

test("Verify excuses commitlint only outside a pull request", () => {
  assert.equal(
    runVerify({
      results: { commitlint: "skipped" },
      event: "workflow_dispatch",
    }).status,
    0,
  );
});

test("a scoped job runs exactly when the scope job says so", () => {
  for (const job of scopedJobs) {
    assert.equal(ci.jobs[job].needs, "scope");
    for (const needed of ["true", "false"]) {
      assert.equal(
        evaluateActionsExpression(ci.jobs[job].if, {
          needs: { scope: { outputs: { [job]: needed } } },
        }),
        needed === "true",
      );
    }
  }
});

test("a dispatched run needs every scoped job", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "scope-dispatch-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const outputPath = join(directory, "output");
  const step = ci.jobs.scope.steps.find(({ id }) => id === "scope");
  const result = spawnSync("bash", ["-ec", step.run], {
    env: {
      ...process.env,
      GITHUB_EVENT_NAME: "workflow_dispatch",
      GITHUB_OUTPUT: outputPath,
    },
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    readFileSync(outputPath, "utf8"),
    "workflow-tests=true\nblueprint=true\n",
  );
  for (const job of scopedJobs) {
    assert.equal(
      ci.jobs.scope.outputs[job],
      `\${{ steps.scope.outputs.${job} }}`,
    );
  }
});

test("Test runs both shards to completion", () => {
  const { strategy, steps } = ci.jobs.test;
  assert.equal(strategy["fail-fast"], false);
  assert.deepEqual(strategy.matrix, { shard: [1, 2] });
  assert.ok(
    steps.some(
      ({ run }) =>
        run ===
        "pnpm test --shard=${{ matrix.shard }}/${{ strategy.job-total }}",
    ),
  );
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
