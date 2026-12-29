import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { retainedFile } from "../artifact/publish.ts";
import { commitFiles, git, initRepository } from "./support/git-fixture.ts";

test("artifact files must stay within their output directory", () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "artifact-files-"));
  const out = join(repo.path, "out");
  mkdirSync(out);
  writeFileSync(join(repo.path, "outside"), "outside");
  writeFileSync(join(out, "inside"), "inside");
  symlinkSync(join(repo.path, "outside"), join(out, "escape"));
  assert.equal(retainedFile(out, "inside").toString(), "inside");
  assert.throws(
    () => retainedFile(out, "../outside"),
    /Invalid artifact file path/,
  );
  assert.throws(
    () => retainedFile(out, join(repo.path, "outside")),
    /Invalid artifact file path/,
  );
  assert.throws(() => retainedFile(out, "escape"), /escapes output directory/);
});

test("Code Tour publishing verifies readback, exact PR identity and base without rebuilding", async () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "artifact-pr-"));
  initRepository(repo.path);
  const base = await commitFiles(repo.path, { page: "before" }, "base");
  const head = await commitFiles(repo.path, { page: "after" }, "head");
  const out = join(repo.path, ".scratch/artifact");
  const bin = join(repo.path, "bin");
  mkdirSync(out, { recursive: true });
  mkdirSync(bin);
  writeFileSync(
    join(out, "code-tour-output.json"),
    JSON.stringify({
      base,
      baseTip: base,
      head,
      body: "<!doctype html><html>Evidence</html>",
    }),
  );
  const pull = join(repo.path, "pull.json");
  const request = join(repo.path, "request.json");
  const repoInfo = { full_name: "andrewck24/volleybro" };
  const valid = {
    state: "open",
    title: "PR",
    head: { sha: head, repo: repoInfo },
    base: { sha: base, ref: "main", repo: repoInfo },
  };
  writeFileSync(pull, JSON.stringify(valid));
  writeFileSync(
    join(bin, "gh"),
    `#!/bin/sh
case "$*" in
  *PUT*) cat > "${request}"; node -e 'const p=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(JSON.stringify({...p,number:1,name:"code-tour"}))' "${request}" ;;
  *artifacts/1*) node -e 'const p=JSON.parse(require("fs").readFileSync(process.argv[1]));if(process.env.BAD_READBACK)p.body="wrong";console.log(JSON.stringify({artifact:{...p,number:1,name:"code-tour"}}))' "${request}" ;;
  *) cat "${pull}" ;;
esac`,
  );
  chmodSync(join(bin, "gh"), 0o755);
  const cli = fileURLToPath(new URL("../artifact/index.ts", import.meta.url));
  const invoke = (bad = false) =>
    spawnSync(process.execPath, [cli, "code-tour", "publish", "9"], {
      cwd: repo.path,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${bin}${delimiter}${process.env.PATH}`,
        BAD_READBACK: bad ? "1" : "",
      },
    });
  assert.equal(invoke().status, 0);
  assert.notEqual(invoke(true).status, 0);
  writeFileSync(pull, JSON.stringify({ ...valid, state: "closed" }));
  assert.notEqual(invoke().status, 0);
  writeFileSync(
    pull,
    JSON.stringify({ ...valid, head: { ...valid.head, sha: base } }),
  );
  assert.notEqual(invoke().status, 0);
  writeFileSync(
    pull,
    JSON.stringify({
      ...valid,
      base: { ...valid.base, repo: { full_name: "other/repo" } },
    }),
  );
  assert.notEqual(invoke().status, 0);
  writeFileSync(
    pull,
    JSON.stringify({ ...valid, base: { ...valid.base, sha: head } }),
  );
  assert.notEqual(invoke().status, 0);
  assert.equal(git(repo.path, "rev-parse", "HEAD"), head);
});

test("artifact CLI refuses legacy overrides before any publish call", () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "artifact-options-"));
  const marker = join(repo.path, "called");
  const fake = join(repo.path, "gh");
  writeFileSync(
    fake,
    `#!/bin/sh
touch "${marker}"
`,
  );
  chmodSync(fake, 0o755);
  const cli = fileURLToPath(new URL("../artifact/index.ts", import.meta.url));
  for (const args of [
    ["visual-diff", "capture", "before", "--publish=9"],
    ["visual-diff", "capture", "before", "--label=after"],
    ["visual-diff", "publish", "1", "--publish=2"],
    ["visual-diff", "publish", "1", "--game=unexpected"],
  ]) {
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd: repo.path,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${repo.path}${delimiter}${process.env.PATH}`,
      },
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Unknown option/);
    assert.equal(existsSync(marker), false);
  }
});
