import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  LANE_COMMANDS,
  LANE_NAMES,
  laneStages,
  planLanes,
  withSegfaultRerun,
} from "../verify.ts";
import { git, initRepository } from "./support/git-fixture.ts";

const script = fileURLToPath(new URL("../verify.ts", import.meta.url));

test("full run requested runs every lane", () => {
  const plan = planLanes(["src/foo.ts"], { all: true, full: true });
  for (const { run, reason } of Object.values(plan)) {
    assert.equal(run, true);
    assert.equal(reason, "full run requested");
  }
});

test("unresolved merge-base runs every lane", () => {
  const plan = planLanes(null, { all: true });
  for (const { run, reason } of Object.values(plan)) {
    assert.equal(run, true);
    assert.equal(reason, "no integration merge-base");
  }
});

test("root config change runs every lane and names the path", () => {
  const plan = planLanes(["src/foo.ts", "package.json"], { all: true });
  for (const { run, reason } of Object.values(plan)) {
    assert.equal(run, true);
    assert.equal(reason, "package.json changed");
  }
});

test("blueprint-only diff runs only static and blueprint", () => {
  const plan = planLanes(["blueprint/content/x.mdx"], { all: true });
  assert.equal(plan.static.run, true);
  assert.equal(plan.blueprint.run, true);
  assert.equal(plan.blueprint.reason, "blueprint/content/x.mdx changed");
  assert.equal(plan["app-test"].run, false);
  assert.equal(plan["app-build"].run, false);
});

test("app-only diff runs static, app-test and app-build, not blueprint", () => {
  const plan = planLanes(["src/components/foo.tsx"], { all: true });
  assert.equal(plan.static.run, true);
  assert.equal(plan["app-test"].run, true);
  assert.equal(plan["app-test"].reason, "src/components/foo.tsx changed");
  assert.equal(plan.integration.run, false);
  assert.equal(plan.workflow.run, false);
  assert.equal(plan["app-build"].run, true);
  assert.equal(plan.blueprint.run, false);
});

test("docs-only diff runs only static", () => {
  const plan = planLanes(["docs/testing-strategy.md"], { all: true });
  assert.equal(plan.static.run, true);
  assert.equal(plan["app-test"].run, false);
  assert.equal(plan["app-build"].run, false);
  assert.equal(plan.blueprint.run, false);
});

test("a markdown file inside src counts as docs", () => {
  const plan = planLanes(["src/components/README.md"], { all: true });
  assert.equal(plan.static.run, true);
  assert.equal(plan["app-test"].run, false);
  assert.equal(plan["app-build"].run, false);
  assert.equal(plan.blueprint.run, false);
});

test("default (non --all) mode ignores scoping", () => {
  const plan = planLanes(["docs/testing-strategy.md"], { all: false });
  assert.equal(plan.static.run, true);
  assert.equal(plan["app-test"].run, true);
  assert.equal(plan["app-build"].run, false);
  assert.equal(plan.blueprint.run, false);
});

test("root config patterns widen to every lane", () => {
  for (const changed of ["tsconfig.json", ".oxlintrc.json", "jest.config.ts"]) {
    const plan = planLanes(["docs/a.md", changed], { all: true });
    for (const lane of LANE_NAMES) assert.equal(plan[lane].run, true, changed);
  }
  assert.equal(
    planLanes(["src/tsconfig.json"], { all: true }).blueprint.run,
    false,
  );
});

test("Blueprint and app-test run alone after the parallel lanes", () => {
  const full = planLanes(["package.json"], { all: true });
  assert.deepEqual(laneStages(full), [
    ["static", "workflow", "integration", "app-build"],
    ["blueprint"],
    ["app-test"],
  ]);

  const byDefault = planLanes([]);
  assert.deepEqual(laneStages(byDefault), [["static"], ["app-test"]]);

  const docsOnly = planLanes(["blueprint/x.mdx"], { all: true });
  assert.deepEqual(laneStages(docsOnly), [["static"], ["blueprint"]]);
});

test("a decision record change runs Blueprint verification, not application or integration builds", () => {
  const plan = planLanes(
    ["blueprint/content/decisions/APP-0001-ci-runs-everything.json"],
    { all: true },
  );
  assert.equal(plan.integration.run, false);
  assert.equal(plan["app-build"].run, false);
  assert.equal(plan["app-test"].run, false);
  assert.equal(plan.workflow.run, false);
  assert.equal(plan.blueprint.run, true);
  assert.equal(
    LANE_COMMANDS.blueprint.some((command) => command.includes("build")),
    true,
  );
});

test("a backend source change plans the integration tests", () => {
  for (const changed of [
    "src/infrastructure/db/repositories/game.repository.mongo.ts",
    "src/app/api/games/route.ts",
    "src/lib/api/wrappers.ts",
  ]) {
    const plan = planLanes([changed], { all: true });
    assert.equal(plan.integration.run, true, changed);
    assert.equal(plan.integration.reason, `${changed} changed`);
  }
});

test("an integration test change plans the integration tests, not the app lanes", () => {
  const plan = planLanes(["test/integration/api/game-rally.itest.ts"], {
    all: true,
  });
  assert.equal(plan.integration.run, true);
  assert.equal(plan["app-test"].run, false);
  assert.equal(plan["app-build"].run, false);
});

test("workflow tooling plans the workflow tests, and only the app's own scripts plan the app lanes", () => {
  for (const changed of [
    "scripts/check-workflow.ts",
    ".github/workflows/ci.yml",
  ]) {
    const plan = planLanes([changed], { all: true });
    assert.equal(plan.workflow.run, true, changed);
    assert.equal(plan["app-build"].run, false, changed);
    assert.equal(plan.integration.run, false, changed);
  }
  const icons = planLanes(["scripts/generate-icons.ts"], { all: true });
  assert.equal(icons["app-build"].run, true);
  assert.equal(icons.workflow.run, true);
});

test("a file the workflow tests read plans them, wherever it lives", () => {
  for (const changed of [
    "DESIGN.md",
    ".changeset/changelog-postprocess.js",
    "blueprint/src/lib/decision-record.ts",
    "commitlint.title.config.js",
    "src/app/globals.css",
    "src/entities/game.ts",
    ".nvmrc",
  ]) {
    assert.equal(
      planLanes([changed], { all: true }).workflow.run,
      true,
      changed,
    );
  }
  for (const changed of ["src/components/foo.tsx", "WORKFLOW.md"]) {
    assert.equal(planLanes([changed], { all: true }).workflow.run, false);
  }
});

test("a Blueprint input plans the Blueprint job, wherever it lives", () => {
  for (const changed of [
    "blueprint/src/pages/index.astro",
    "DESIGN.md",
    ".gitignore",
    "postcss.config.ts",
    "test/support/gates.ts",
    "test/support/msw/server.ts",
    "next.config.ts",
    ".github/workflows/ci.yml",
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    ".npmrc",
    ".nvmrc",
  ]) {
    assert.equal(
      planLanes([changed], { all: true }).blueprint.run,
      true,
      changed,
    );
  }
  for (const changed of [
    "src/components/foo.tsx",
    "test/support/doubles/index.ts",
    "WORKFLOW.md",
    ".github/workflows/claude.yml",
  ]) {
    assert.equal(
      planLanes([changed], { all: true }).blueprint.run,
      false,
      changed,
    );
  }
});

test("a change to vercel.json runs the workflow tests that guard it", () => {
  assert.equal(planLanes(["vercel.json"], { all: true }).workflow.run, true);
});

test("the CI scope job reads the pull request diff, including a moved script", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "verify-scope-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  initRepository(cwd);
  const commit = (message: string) => {
    git(cwd, "add", "-A");
    git(cwd, "commit", "--quiet", "-m", message);
  };
  const needed = () =>
    execFileSync(process.execPath, [script, "--pr-scope"], {
      cwd,
      encoding: "utf8",
    }).trim();
  mkdirSync(join(cwd, "scripts"));
  writeFileSync(join(cwd, "scripts", "tool.ts"), "export {};\n");
  commit("base");
  writeFileSync(join(cwd, "page.tsx"), "export {};\n");
  commit("app only");
  assert.equal(needed(), "workflow-tests=false\nblueprint=false");
  git(cwd, "mv", "scripts/tool.ts", "tool.ts");
  commit("move");
  assert.equal(needed(), "workflow-tests=true\nblueprint=false");
  writeFileSync(join(cwd, "DESIGN.md"), "# Design\n");
  commit("design document only");
  assert.equal(needed(), "workflow-tests=true\nblueprint=true");
  writeFileSync(join(cwd, ".gitignore"), "out\n");
  commit("ignore rules only");
  assert.equal(needed(), "workflow-tests=false\nblueprint=true");
});

test("pnpm verify runs static analysis and unit tests, and static no longer runs the workflow tests", () => {
  const plan = planLanes([]);
  assert.deepEqual(laneStages(plan), [["static"], ["app-test"]]);
  assert.equal(
    LANE_COMMANDS.static.some((command) => command.includes("test:workflow")),
    false,
  );
});

function attempts(...results: { ok: boolean; output: string }[]) {
  let calls = 0;
  const runOnce = async () => {
    const result = results[calls++];
    assert.ok(result);
    return result;
  };
  return { runOnce, calls: () => calls };
}

test("a Jest lane that died with a worker SIGSEGV reruns exactly once", async () => {
  const crash = {
    ok: false,
    output: "terminated by another process: signal=SIGSEGV",
  };
  for (const lane of ["app-test", "blueprint"]) {
    const passing = attempts(crash, { ok: true, output: "" });
    const result = await withSegfaultRerun(lane, passing.runOnce);
    assert.deepEqual(result, {
      attempt: { ok: true, output: "" },
      retried: true,
    });
    assert.equal(passing.calls(), 2);
  }
  const staticRun = attempts(crash);
  assert.deepEqual(await withSegfaultRerun("static", staticRun.runOnce), {
    attempt: crash,
    retried: false,
  });
  assert.equal(staticRun.calls(), 1);

  const crashesTwice = attempts(crash, crash);
  const failed = await withSegfaultRerun("app-test", crashesTwice.runOnce);
  assert.equal(failed.attempt.ok, false);
  assert.equal(crashesTwice.calls(), 2);
});

test("an ordinary failure or a pass does not rerun the lane", async () => {
  for (const first of [
    { ok: false, output: "Expected 2, received 3" },
    { ok: true, output: "terminated by another process: signal=SIGSEGV" },
  ]) {
    const run = attempts(first);
    const result = await withSegfaultRerun("app-test", run.runOnce);
    assert.equal(result.retried, false);
    assert.equal(run.calls(), 1);
  }
});
