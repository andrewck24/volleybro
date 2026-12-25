import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import test, { type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { previewDecision, type Target } from "../preview-scope.ts";
import { git, initRepository } from "./support/git-fixture.ts";

const root = fileURLToPath(new URL("../..", import.meta.url));
const ignoreCommand: string = JSON.parse(
  readFileSync(join(root, "vercel.json"), "utf8"),
).ignoreCommand;

const BRANCH = "docs/change";
const REPOSITORY_URL = "https://github.com/andrewck24/volleybro.git";

function write(cwd: string, path: string, content = path) {
  mkdirSync(dirname(join(cwd, path)), { recursive: true });
  writeFileSync(join(cwd, path), `${content}\n`);
}

function commit(cwd: string, ...paths: string[]) {
  for (const path of paths) write(cwd, path);
  git(cwd, "add", "-A");
  git(cwd, "commit", "--quiet", "--allow-empty", "-m", "change");
}

function scenario(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), "preview-build-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const remote = join(directory, "remote");
  mkdirSync(remote);
  initRepository(remote);
  git(remote, "config", "uploadpack.allowFilter", "true");
  git(remote, "config", "uploadpack.allowAnySHA1InWant", "true");
  commit(remote, "src/app/page.tsx", "docs/guide.md", "README.md");
  git(remote, "switch", "--quiet", "-c", BRANCH);

  const clone = (depth = 10) => {
    const path = mkdtempSync(join(directory, "clone-"));
    git(
      directory,
      "clone",
      "--quiet",
      `--depth=${depth}`,
      "--branch",
      BRANCH,
      pathToFileURL(remote).href,
      path,
    );
    git(
      path,
      "config",
      `url.${pathToFileURL(remote).href}.insteadOf`,
      REPOSITORY_URL,
    );
    git(path, "remote", "remove", "origin");
    return path;
  };
  const env = (cwd: string, branch = BRANCH) => ({
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_SHA: git(cwd, "rev-parse", "HEAD"),
    WORKERS_CI_BRANCH: branch,
    WORKERS_CI_COMMIT_SHA: git(cwd, "rev-parse", "HEAD"),
  });
  const builds = (target: Target, cwd = clone()) =>
    previewDecision(target, cwd, env(cwd)).build;
  const mainMoves = (...paths: string[]) => {
    git(remote, "switch", "--quiet", "main");
    commit(remote, ...paths);
    git(remote, "switch", "--quiet", BRANCH);
  };
  const mergeMain = () =>
    git(remote, "merge", "--quiet", "--no-edit", "--no-ff", "main");

  return { directory, remote, clone, env, builds, mainMoves, mergeMain };
}

const TARGETS: Target[] = ["app", "blueprint", "storybook"];

function outcomes(builds: (target: Target) => boolean) {
  return TARGETS.filter((target) => builds(target));
}

test("a documentation pull request builds nothing", (t) => {
  const { remote, builds } = scenario(t);
  commit(remote, "docs/guide-2.md", "CONTRIBUTING.md", ".changeset/note.md");
  assert.deepEqual(outcomes(builds), []);
});

test("each changed path builds the deployments that read it", async (t) => {
  const cases: [string, Target[]][] = [
    ["src/lib/utils.ts", ["app"]],
    ["test/support/render.tsx", ["app"]],
    ["scripts/tool.ts", ["app"]],
    ["notes/plan.md", ["app"]],
    ["public/favicon.ico", ["app"]],
    ["src/components/ui/button.tsx", ["app", "storybook"]],
    ["src/components/ui/__tests__/button.test.tsx", ["app"]],
    ["src/components/team/list.tsx", ["app"]],
    ["src/stories/ui/button.stories.tsx", ["app", "storybook"]],
    [".storybook/preview.tsx", ["app", "storybook"]],
    ["package.json", ["app", "blueprint", "storybook"]],
    ["blueprint/package.json", ["blueprint", "storybook"]],
    ["blueprint/src/page.astro", ["blueprint"]],
    ["blueprint/content/features/team/index.mdx", []],
    ["blueprint/content/decisions/APP-0001.json", []],
    ["DESIGN.md", ["blueprint"]],
    [".github/workflows/ci.yml", []],
    ["test/support/gates.ts", ["app", "blueprint"]],
  ];
  for (const [path, expected] of cases) {
    await t.test(path, (inner) => {
      const { remote, builds } = scenario(inner);
      commit(remote, path);
      assert.deepEqual(outcomes(builds), expected);
    });
  }
});

test("merging main keeps the comparison on what the branch changes", (t) => {
  const { remote, builds, mainMoves, mergeMain } = scenario(t);
  commit(remote, "docs/guide-2.md");
  mainMoves("package.json", "src/components/ui/button.tsx", "blueprint/a.ts");
  mergeMain();
  assert.deepEqual(outcomes(builds), []);
});

test("an app change still builds after main moves past it", (t) => {
  const { remote, builds, mainMoves } = scenario(t);
  commit(remote, "src/app/layout.tsx");
  mainMoves("docs/other.md");
  assert.equal(builds("app"), true);
});

test("reverting a change main has made since the branch point builds", (t) => {
  const { remote, builds, mainMoves, mergeMain } = scenario(t);
  mainMoves("src/app/new.tsx");
  mergeMain();
  git(remote, "rm", "--quiet", "src/app/new.tsx");
  commit(remote);
  assert.equal(builds("app"), true);
});

test("moving an app file into documentation builds the app", (t) => {
  const { remote, builds } = scenario(t);
  mkdirSync(join(remote, "docs"), { recursive: true });
  git(remote, "mv", "src/app/page.tsx", "docs/page.tsx");
  commit(remote);
  assert.equal(builds("app"), true);
});

test("a branch longer than the clone depth is still compared", (t) => {
  const { remote, builds, clone, mainMoves } = scenario(t);
  for (let index = 0; index < 4; index++) commit(remote, `docs/${index}.md`);
  mainMoves("src/app/later.tsx");
  const cwd = clone(2);
  assert.equal(builds("app", cwd), false);
});

test("an app change older than the clone depth still builds", (t) => {
  const { remote, builds, clone } = scenario(t);
  commit(remote, "src/app/early.tsx");
  for (let index = 0; index < 4; index++) commit(remote, `docs/${index}.md`);
  assert.equal(builds("app", clone(2)), true);
});

test("a comparison that cannot be made runs the build", async (t) => {
  await t.test("main cannot be fetched", (inner) => {
    const { remote, clone, builds } = scenario(inner);
    commit(remote, "docs/a.md");
    const cwd = clone();
    rmSync(remote, { recursive: true, force: true });
    for (const target of TARGETS) assert.equal(builds(target, cwd), true);
  });

  await t.test("no common history", (inner) => {
    const { remote, builds } = scenario(inner);
    git(remote, "checkout", "--quiet", "--orphan", "other");
    commit(remote, "docs/a.md");
    git(remote, "branch", "--quiet", "-M", BRANCH);
    assert.equal(builds("app"), true);
  });

  await t.test("two merge bases", (inner) => {
    const { remote, builds, mainMoves } = scenario(inner);
    commit(remote, "docs/a.md");
    const first = git(remote, "rev-parse", "HEAD");
    mainMoves("docs/b.md");
    const second = git(remote, "rev-parse", "main");
    git(remote, "merge", "--quiet", "--no-edit", "main");
    git(remote, "switch", "--quiet", "main");
    git(remote, "merge", "--quiet", "--no-edit", "--no-ff", first);
    git(remote, "switch", "--quiet", BRANCH);
    const bases = git(remote, "merge-base", "--all", "main", BRANCH);
    assert.deepEqual(bases.split("\n").sort(), [first, second].sort());
    assert.equal(builds("app"), true);
  });

  await t.test("nothing differs from main", (inner) => {
    const { builds } = scenario(inner);
    assert.equal(builds("app"), true);
  });

  await t.test("the checkout is not the deployed commit", (inner) => {
    const { remote, clone, env } = scenario(inner);
    commit(remote, "docs/a.md");
    const cwd = clone();
    for (const sha of ["0".repeat(40), ""]) {
      const vars = { ...env(cwd), VERCEL_GIT_COMMIT_SHA: sha };
      assert.equal(previewDecision("app", cwd, vars).build, true);
    }
  });

  await t.test("not a repository", (inner) => {
    const { directory, env, clone } = scenario(inner);
    const empty = mkdtempSync(join(directory, "empty-"));
    const vars = env(clone());
    assert.equal(previewDecision("app", empty, vars).build, true);
  });
});

test("outside a pull request branch every deployment builds", async (t) => {
  const { remote, clone, env } = scenario(t);
  commit(remote, "docs/a.md");
  const cwd = clone();
  for (const branch of ["main", ""]) {
    for (const target of ["blueprint", "storybook"] as const) {
      const decision = previewDecision(target, cwd, env(cwd, branch));
      assert.equal(decision.build, true, `${target} ${branch}`);
    }
  }
  for (const vercel of ["production", "development", undefined]) {
    const vars = { ...env(cwd), VERCEL_ENV: vercel };
    assert.equal(previewDecision("app", cwd, vars).build, true);
  }
});

test("the release branches build no Storybook, whatever they change", (t) => {
  const { remote, clone, env } = scenario(t);
  commit(remote, "package.json", "src/components/ui/button.tsx");
  const cwd = clone();
  const storybook = (branch: string) =>
    previewDecision("storybook", cwd, env(cwd, branch)).build;
  assert.equal(storybook("changeset-release/main"), false);
  assert.equal(
    storybook("changesets-ghcommit-temp/changeset-release/main"),
    false,
  );
  assert.equal(storybook("changeset-release/main-fix"), true);
  assert.equal(
    previewDecision("blueprint", cwd, env(cwd, "changeset-release/main")).build,
    true,
  );
  assert.equal(
    previewDecision("app", cwd, env(cwd, "changeset-release/main")).build,
    true,
  );
});

function vercelStep(t: TestContext, cwd: string, vars: NodeJS.ProcessEnv) {
  const bin = mkdtempSync(join(tmpdir(), "preview-git-"));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  const marker = join(bin, "called");
  const real = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
  writeFileSync(
    join(bin, "git"),
    `#!/bin/sh\necho "$@" >> '${marker}'\nexec '${real}' "$@"\n`,
  );
  chmodSync(join(bin, "git"), 0o755);
  const result = spawnSync("bash", ["-c", ignoreCommand], {
    cwd,
    env: {
      HOME: process.env.HOME,
      PATH: [bin, dirname(process.execPath), process.env.PATH].join(delimiter),
      ...vars,
    },
  });
  return { status: result.status, usedGit: existsSync(marker) };
}

function addScripts(remote: string) {
  mkdirSync(join(remote, "scripts"), { recursive: true });
  for (const name of [
    "preview-build.ts",
    "preview-scope.ts",
    "build-inputs.ts",
  ]) {
    cpSync(join(root, "scripts", name), join(remote, "scripts", name));
  }
  write(remote, "package.json", '{ "type": "module" }');
}

test("vercel.json rejects an ignoreCommand longer than 256 characters", () => {
  assert.ok(ignoreCommand.length <= 256);
});

test("Vercel skips only a preview whose script says so", async (t) => {
  const { remote, clone, env, mergeMain } = scenario(t);
  git(remote, "switch", "--quiet", "main");
  addScripts(remote);
  commit(remote);
  git(remote, "switch", "--quiet", BRANCH);
  mergeMain();
  commit(remote, "docs/a.md");
  const cwd = clone();

  await t.test("a documentation preview is skipped", (inner) => {
    assert.equal(vercelStep(inner, cwd, env(cwd)).status, 0);
  });

  await t.test("production and unset run no Git and build", (inner) => {
    for (const VERCEL_ENV of ["production", "development", undefined]) {
      const step = vercelStep(inner, cwd, { ...env(cwd), VERCEL_ENV });
      assert.deepEqual(step, { status: 1, usedGit: false });
    }
  });

  await t.test("a script that crashes or does nothing builds", (inner) => {
    for (const body of ["throw new Error('broken');", "", "process.exit(0);"]) {
      writeFileSync(join(cwd, "scripts", "preview-build.ts"), body);
      assert.equal(vercelStep(inner, cwd, env(cwd)).status, 1, body);
    }
    rmSync(join(cwd, "scripts"), { recursive: true });
    assert.equal(vercelStep(inner, cwd, env(cwd)).status, 1);
  });
});

test("a Workers preview runs its command only when it must build", (t) => {
  const { remote, clone, env } = scenario(t);
  commit(remote, "docs/a.md");
  const cwd = clone();
  const script = join(root, "scripts", "preview-build.ts");
  const run = (branch: string, command: string) =>
    spawnSync(process.execPath, [script, "blueprint", command], {
      cwd,
      env: { ...process.env, ...env(cwd, branch) },
      encoding: "utf8",
    });

  const skipped = run(BRANCH, "exit 7");
  assert.equal(skipped.status, 0, skipped.stderr);
  assert.match(skipped.stdout, /skip/);
  assert.equal(run("main", "exit 7").status, 7);
  assert.equal(run("main", "true").status, 0);
});
