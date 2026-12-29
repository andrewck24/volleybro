import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { assertSixPlayerLineup } from "../capture/checks.ts";
import { commitFiles, initRepository } from "./support/git-fixture.ts";

const captureCli = fileURLToPath(
  new URL("../artifact/index.ts", import.meta.url),
);

test("capture refuses untracked files and allows ignored files", async () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "capture-tree-"));
  const cwd = repo.path;
  initRepository(cwd);
  await commitFiles(cwd, { ".gitignore": "ignored\n" }, "base");
  writeFileSync(join(cwd, "ignored"), "");
  const capture = () =>
    spawnSync(
      process.execPath,
      [
        captureCli,
        "visual-diff",
        "capture",
        "before",
        "--game=fixture",
        "--screen=/",
        "--storage-state=missing-state.json",
      ],
      { cwd, encoding: "utf8" },
    ).stderr;

  assert.match(capture(), /storage state file not found/);
  writeFileSync(join(cwd, "untracked"), "");
  assert.match(capture(), /clean working tree.*commit or stash/i);
});

test("a refused capture leaves no earlier run to publish", async () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "capture-run-"));
  const cwd = repo.path;
  initRepository(cwd);
  await commitFiles(cwd, { ".gitignore": "out\n" }, "base");
  mkdirSync(join(cwd, "out"));
  writeFileSync(join(cwd, "out/before.json"), "{}");
  spawnSync(
    process.execPath,
    [
      captureCli,
      "visual-diff",
      "capture",
      "before",
      "--game=fixture",
      "--screen=/",
      "--out=out",
      "--storage-state=missing-state.json",
    ],
    { cwd },
  );
  assert.equal(existsSync(join(cwd, "out/before.json")), false);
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
