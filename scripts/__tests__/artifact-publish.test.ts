import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  rmSync,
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

test("Code Tour publishing sends the retained output only to the exact PR and verifies readback", async () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "artifact-pr-"));
  initRepository(repo.path);
  const base = await commitFiles(repo.path, { page: "before" }, "base");
  const head = await commitFiles(repo.path, { page: "after" }, "head");
  const out = join(repo.path, ".scratch/artifact");
  const bin = join(repo.path, "bin");
  mkdirSync(out, { recursive: true });
  mkdirSync(bin);
  const retained = {
    base,
    baseTip: base,
    head,
    body: "<!doctype html><html>Evidence</html>",
  };
  const output = join(out, "code-tour-output.json");
  writeFileSync(output, JSON.stringify(retained));
  const pull = join(repo.path, "pull.json");
  const moved = join(repo.path, "moved.json");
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
reply() { node -e 'const [file,key,wrap]=process.argv.slice(1);const p={...JSON.parse(require("fs").readFileSync(file)),number:1,name:"code-tour"};const bad={body:"wrong",name:"other",number:2,commit_oid:"0".repeat(40)};if(key)p[key]=bad[key];console.log(JSON.stringify(wrap?{artifact:p}:p))' "${request}" "$1" "$2"; }
case "$*" in
  *PUT*) cat > "${request}"; if [ -f "${moved}" ]; then cp "${moved}" "${pull}"; fi; reply "$BAD_WRITE" ;;
  *artifacts/1*) reply "$BAD_READBACK" wrap ;;
  *) cat "${pull}" ;;
esac`,
  );
  chmodSync(join(bin, "gh"), 0o755);
  const cli = fileURLToPath(new URL("../artifact/index.ts", import.meta.url));
  const invoke = (env: Record<string, string> = {}, ...extra: string[]) =>
    spawnSync(process.execPath, [cli, "code-tour", "publish", "9", ...extra], {
      cwd: repo.path,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${bin}${delimiter}${process.env.PATH}`,
        ...env,
      },
    });
  const published = invoke();
  assert.equal(published.status, 0, published.stderr);
  const sent = JSON.parse(readFileSync(request, "utf8"));
  assert.equal(sent.body, retained.body);
  assert.equal(sent.commit_oid, head);
  for (const key of ["body", "name", "commit_oid"])
    assert.notEqual(invoke({ BAD_WRITE: key }).status, 0, `write ${key}`);
  for (const key of ["body", "name", "number", "commit_oid"])
    assert.notEqual(invoke({ BAD_READBACK: key }).status, 0, `read ${key}`);
  writeFileSync(moved, JSON.stringify({ ...valid, state: "closed" }));
  assert.notEqual(invoke().status, 0, "PR closed during publication");
  rmSync(moved);
  writeFileSync(pull, JSON.stringify(valid));

  const refused = (label: string, ...extra: string[]) => {
    rmSync(request, { force: true });
    assert.notEqual(invoke({}, ...extra).status, 0, label);
    assert.equal(existsSync(request), false, `${label}: sent`);
  };
  refused("extra flag", "--force");
  writeFileSync(output, JSON.stringify({ ...retained, baseTip: head }));
  refused("build base");
  writeFileSync(output, JSON.stringify(retained));
  git(repo.path, "switch", "-q", "--detach", base);
  refused("local HEAD");
  git(repo.path, "switch", "-q", "--detach", head);
  const other = { full_name: "other/repo" };
  for (const [label, override] of [
    ["state", { state: "closed" }],
    ["head", { head: { ...valid.head, sha: base } }],
    ["head repository", { head: { ...valid.head, repo: other } }],
    ["base repository", { base: { ...valid.base, repo: other } }],
    ["base ref", { base: { ...valid.base, ref: "release" } }],
    ["comparison", { base: { ...valid.base, sha: head } }],
  ] as const) {
    writeFileSync(pull, JSON.stringify({ ...valid, ...override }));
    refused(label);
  }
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
