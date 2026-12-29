import assert from "node:assert/strict";
import {
  mkdtempDisposableSync,
  readFileSync,
  mkdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { buildTour } from "../artifact/code-tour.ts";
import { diffRows } from "../artifact/diff-rows.ts";
import { commitFiles, git, initRepository } from "./support/git-fixture.ts";

const fixture = {
  title: "<tour>",
  summary: "Review changed declarations",
  chapters: [
    {
      title: "Changes",
      intro: "Read carefully",
      stops: [
        {
          title: "Change",
          detail: "<script>",
          path: "sample.ts",
          side: "after",
          start: 2,
          end: 3,
        },
      ],
    },
  ],
  risks: ["None"],
  omissions: [{ path: "other.txt", reason: "Separate generated content" }],
};

test("Code Tour uses actual Git rows and colors, rejects uncovered and invalid stops", async () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "code-tour-"));
  initRepository(repo.path);
  const base = await commitFiles(
    repo.path,
    { "sample.ts": "const before = 1;\n\nconst x = 2;\n" },
    "base",
  );
  const head = await commitFiles(
    repo.path,
    {
      "sample.ts": "const before = 1;\n\nconst x = 3;\n",
      "other.txt": "new\n",
    },
    "head",
  );
  const original = process.cwd();
  process.chdir(repo.path);
  try {
    const html = await buildTour(fixture, base, head);
    assert.match(html, /&lt;tour&gt;/);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /class="line add"/);
    assert.match(html, /--light:#/);
    assert.match(html, new RegExp(head));
    assert.doesNotMatch(html, /<script>/);
    assert.match(
      html,
      /\.code\s*\{[^}]*-webkit-text-size-adjust:\s*100%;[^}]*text-size-adjust:\s*100%;[^}]*\}/,
    );
    assert.match(
      html,
      /\.code \.line,\s*\.code \.line code,\s*\.code \.line code span\s*\{\s*font:\s*inherit;/,
    );
    assert.equal(html.match(/-webkit-text-size-adjust:/g)?.length, 1);
    assert.doesNotMatch(html, /user-scalable|maximum-scale/);
    const duplicate = structuredClone(fixture);
    duplicate.chapters[0]!.stops.push({ ...duplicate.chapters[0]!.stops[0]! });
    await assert.rejects(
      buildTour(duplicate, base, head),
      /Duplicate Code Tour stop/,
    );
    await assert.rejects(
      buildTour({ ...fixture, omissions: [] }, base, head),
      /Uncovered changed path/,
    );
    const invalid = structuredClone(fixture);
    invalid.chapters[0]!.stops[0]!.end = 99;
    await assert.rejects(
      buildTour(invalid, base, head),
      /Invalid source range/,
    );
    const unchanged = structuredClone(fixture);
    unchanged.chapters[0]!.stops[0]!.end = 2;
    await assert.rejects(
      buildTour(unchanged, base, head),
      /does not cover a changed line/,
    );
    git(repo.path, "update-ref", "refs/remotes/origin/main", base);
    mkdirSync(".scratch/artifact", { recursive: true });
    writeFileSync(".scratch/artifact/code-tour.json", JSON.stringify(fixture));
    const cli = fileURLToPath(new URL("../artifact/index.ts", import.meta.url));
    const result = spawnSync(process.execPath, [cli, "code-tour", "build"], {
      cwd: repo.path,
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(
      readFileSync(".scratch/artifact/code-tour-output.json", "utf8"),
    );
    assert.equal(output.head, head);
    assert.equal(output.base, base);
    assert.equal(
      output.body,
      readFileSync(".scratch/artifact/code-tour.html", "utf8"),
    );
  } finally {
    process.chdir(original);
  }
});

test("diff rows preserve genuine empty lines and omit no-newline markers", () => {
  assert.deepEqual(
    diffRows("@@ -1,2 +1,2 @@\n \n-old\n+new\n\\ No newline at end of file\n"),
    [
      { kind: "context", hunk: 1, before: 1, after: 1, text: "" },
      { kind: "del", hunk: 1, before: 2, text: "old" },
      { kind: "add", hunk: 1, after: 2, text: "new" },
    ],
  );
});

test("Code Tour validates renamed and deleted files, and explicit binary/symlink omissions", async () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "code-tour-paths-"));
  initRepository(repo.path);
  const base = await commitFiles(
    repo.path,
    {
      "old.ts": "const a=1;\nconst b=2;\nconst c=3;\nconst d=4;\nconst e=5;\n",
      "removed.txt": "removed without newline",
      "original.txt": "unchanged content for copying\n",
    },
    "base",
  );
  renameSync(join(repo.path, "old.ts"), join(repo.path, "new.ts"));
  rmSync(join(repo.path, "removed.txt"));
  writeFileSync(join(repo.path, "binary.bin"), Buffer.from([0, 1, 2, 3]));
  symlinkSync("original.txt", join(repo.path, "link.txt"));
  const head = await commitFiles(
    repo.path,
    {
      "new.ts": "const a=1;\nconst b=2;\nconst c=3;\nconst d=4;\nconst e=6;\n",
      "copy.txt": "unchanged content for copying\n",
    },
    "head",
  );
  const original = process.cwd();
  process.chdir(repo.path);
  try {
    const input = {
      title: "Tour",
      summary: "Changed paths",
      risks: [],
      chapters: [
        {
          title: "Changes",
          intro: "Compare",
          stops: [
            {
              title: "Renamed",
              detail: "one line",
              path: "new.ts",
              side: "after",
              start: 5,
              end: 5,
            },
            {
              title: "Deleted",
              detail: "removed",
              path: "removed.txt",
              side: "before",
              start: 1,
              end: 1,
            },
          ],
        },
      ],
      omissions: [
        { path: "binary.bin", reason: "Binary" },
        { path: "link.txt", reason: "Symlink target" },
        { path: "copy.txt", reason: "Pure copy" },
      ],
    };
    const html = await buildTour(input, base, head);
    assert.match(html, /old.ts → new.ts/);
    assert.match(html, /original.txt → copy.txt/);
    assert.match(html, /class="line del"/);
    assert.match(html, /class="line add"/);
    assert.match(html, /non-text/);
    assert.match(html, /removed without newline/);
    await assert.rejects(
      buildTour({ ...input, omissions: input.omissions.slice(1) }, base, head),
      /Uncovered changed path/,
    );
  } finally {
    process.chdir(original);
  }
});
