import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { assertSixPlayerLineup } from "../capture/checks.ts";
import { commitFiles, git, initRepository } from "./support/git-fixture.ts";

const captureCli = fileURLToPath(
  new URL("../capture/index.ts", import.meta.url),
);

test("capture allows ignored files and refuses staged, unstaged and untracked changes before reading storage state", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "capture-tree-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  initRepository(cwd);
  await commitFiles(
    cwd,
    { ".gitignore": ".scratch/\n", "page.ts": "base" },
    "base",
  );
  await mkdir(join(cwd, ".scratch"));
  await writeFile(join(cwd, ".scratch", "before.json"), "{}");

  const capture = () =>
    spawnSync(
      process.execPath,
      [
        captureCli,
        "--label",
        "before",
        "--game",
        "fixture",
        "--screen",
        "/",
        "--storage-state",
        join(cwd, "missing-state.json"),
      ],
      { cwd, encoding: "utf8" },
    ).stderr.trim();

  assert.match(capture(), /storage state file not found/);
  await writeFile(join(cwd, "page.ts"), "modified");
  assert.match(capture(), /clean working tree.*commit or stash/i);
  git(cwd, "add", "page.ts");
  assert.match(capture(), /clean working tree.*commit or stash/i);
  git(cwd, "restore", "--staged", "--worktree", "page.ts");
  await writeFile(join(cwd, "new-page.ts"), "untracked");
  assert.match(capture(), /clean working tree.*commit or stash/i);
});

test("capture refuses a working tree changed by the build", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "capture-build-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  initRepository(cwd);
  await commitFiles(
    cwd,
    {
      ".gitignore": ".env.local\n.scratch/\nnode_modules/\n",
      "page.ts": "base",
    },
    "base",
  );
  await mkdir(join(cwd, ".scratch"));
  await writeFile(join(cwd, ".scratch", "state.json"), "{}");
  await writeFile(join(cwd, ".env.local"), "CAPTURE_MONGODB_URI=fixture");
  const next = join(cwd, "node_modules", "next", "dist", "bin");
  await mkdir(next, { recursive: true });
  await writeFile(
    join(next, "next"),
    `
const { writeFileSync } = require("node:fs");
if (process.argv[2] !== "build") process.exit(1);
writeFileSync("page.ts", "changed during build");
`,
  );

  const result = spawnSync(
    process.execPath,
    [
      captureCli,
      "--label",
      "before",
      "--game",
      "fixture",
      "--screen",
      "/",
      "--storage-state",
      ".scratch/state.json",
    ],
    { cwd, encoding: "utf8" },
  );

  assert.equal(result.status, 1);
  assert.match(result.stderr, /clean working tree.*commit or stash/i);
});

test("publish requires the before commit in both the PR head and base history", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "capture-publish-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  initRepository(cwd);
  const common = await commitFiles(cwd, { "page.ts": "common" }, "common");
  const base = await commitFiles(cwd, { "page.ts": "base" }, "base");
  git(cwd, "switch", "--quiet", "-c", "pr", common);
  const branchBefore = await commitFiles(
    cwd,
    { "page.ts": "pr before" },
    "pr before",
  );
  const head = await commitFiles(cwd, { "page.ts": "pr head" }, "pr head");
  const fixtures = join(cwd, "fixtures");
  await mkdir(fixtures);
  await writeFile(
    join(fixtures, "gh"),
    `#!/bin/sh
for argument do
  case "$argument" in
    'repos/{owner}/{repo}/pulls/1') printf "%s\\n" "$FIXTURE_PULL"; exit 0 ;;
    'repos/{owner}/{repo}/pulls/1/artifacts/before-after') cat >/dev/null; exit 0 ;;
  esac
done
exit 1
`,
    { mode: 0o755 },
  );
  await writeFile(
    join(fixtures, "after.json"),
    JSON.stringify({ commit: head, screens: [] }),
  );

  for (const before of [common, branchBefore, base]) {
    await writeFile(
      join(fixtures, "before.json"),
      JSON.stringify({ commit: before, screens: [] }),
    );
    const result = spawnSync(
      process.execPath,
      [captureCli, "--publish", "1", "--out", fixtures],
      {
        cwd,
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${fixtures}:${process.env.PATH}`,
          FIXTURE_PULL: JSON.stringify({
            state: "open",
            head: { sha: head },
            base: { sha: base },
          }),
        },
      },
    );
    if (before === common) {
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /published before-after/);
    } else {
      assert.equal(result.status, 1);
      assert.match(result.stderr, /not published:.*capture before again/i);
    }
  }
});

test("six-player check fails unless the set has six starters", () => {
  const game = (ids: (string | null)[]) => ({
    sets: [{ lineups: { home: { starting: ids.map((id) => ({ id })) } } }],
  });
  assertSixPlayerLineup(game(["1", "2", "3", "4", "5", "6"]), 0);
  assert.throws(
    () => assertSixPlayerLineup(game(["1", "2", "3", "4", "5", null]), 0),
    /5 starting players/,
  );
  assert.throws(() => assertSixPlayerLineup(game([]), 1), /no set 1 lineup/);
});
