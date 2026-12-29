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
import { fakeGh } from "./support/fake-gh.ts";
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
  mkdirSync(out, { recursive: true });
  const gh = fakeGh(repo.path, { name: "code-tour", number: 1 });
  const { pull, moved, request } = gh;
  const retained = {
    base,
    baseTip: base,
    head,
    body: "<!doctype html><html>Evidence</html>",
  };
  const output = join(out, "code-tour-output.json");
  writeFileSync(output, JSON.stringify(retained));
  const repoInfo = { full_name: "andrewck24/volleybro" };
  const valid = {
    state: "open",
    title: "PR",
    head: { sha: head, repo: repoInfo },
    base: { sha: base, ref: "main", repo: repoInfo },
  };
  writeFileSync(pull, JSON.stringify(valid));
  const cli = fileURLToPath(new URL("../artifact/index.ts", import.meta.url));
  const invoke = (env: Record<string, string> = {}, ...extra: string[]) =>
    spawnSync(process.execPath, [cli, "code-tour", "publish", "9", ...extra], {
      cwd: repo.path,
      encoding: "utf8",
      env: {
        ...process.env,
        ...gh.env,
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

  const refused = (label: string, error: RegExp, ...extra: string[]) => {
    rmSync(request, { force: true });
    const result = invoke({}, ...extra);
    assert.notEqual(result.status, 0, label);
    assert.match(result.stderr, error, label);
    assert.equal(existsSync(request), false, `${label}: sent`);
  };
  refused("extra flag", /Usage/, "--force");
  writeFileSync(output, JSON.stringify({ ...retained, baseTip: head }));
  refused("build base", new RegExp(`base ${base} .* ${head}: build it again`));
  writeFileSync(output, JSON.stringify(retained));
  git(repo.path, "switch", "-q", "--detach", base);
  refused("local HEAD", new RegExp(`${head} .* ${base}: build it again`));
  git(repo.path, "switch", "-q", "--detach", head);
  const other = { full_name: "other/repo" };
  for (const [label, override, error] of [
    ["state", { state: "closed" }, /state/],
    [
      "head",
      { head: { ...valid.head, sha: base } },
      new RegExp(`PR head is ${base} .* ${head}: push`),
    ],
    ["head repository", { head: { ...valid.head, repo: other } }, /full_name/],
    ["base repository", { base: { ...valid.base, repo: other } }, /full_name/],
    ["base ref", { base: { ...valid.base, ref: "release" } }, /ref/],
    [
      "comparison",
      { base: { ...valid.base, sha: head } },
      new RegExp(`${head} .* ${base}: fetch origin main and build again`),
    ],
  ] as const) {
    writeFileSync(pull, JSON.stringify({ ...valid, ...override }));
    refused(label, error);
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
