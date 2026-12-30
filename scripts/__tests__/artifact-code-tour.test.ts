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
import { changedFiles } from "../artifact/git-diff.ts";
import { commitFiles, git, initRepository } from "./support/git-fixture.ts";

function treeRow(html: string, name: string) {
  const rows = html.split('<li class="tree-file">').slice(1);
  const row = rows.find((r) => r.includes(`>${name}<`));
  assert.ok(row, `no tree row for ${name}`);
  return row.split("</li>")[0]!;
}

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
    const html = await buildTour(
      {
        ...fixture,
        risks: ["<i>risk</i>"],
        omissions: [{ path: "other.txt", reason: "<i>reason</i>" }],
      },
      base,
      head,
    );
    assert.match(html, /<li>&lt;i&gt;risk&lt;\/i&gt;<\/li>/);
    assert.match(html, /<li>other.txt — &lt;i&gt;reason&lt;\/i&gt;<\/li>/);
    assert.match(html, /&lt;tour&gt;/);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /class="line add"/);
    assert.match(html, /--light:#/);
    assert.match(html, new RegExp(head));
    assert.equal(html.split("<script>").length - 1, 1);
    const [chapter] = fixture.chapters;
    const [omitted] = fixture.omissions;
    const [first] = chapter!.stops;
    const withStops = (...stops: object[]) => ({
      ...fixture,
      chapters: [{ ...chapter, stops }],
    });
    const omitting = (path: string) => ({
      ...fixture,
      omissions: [omitted, { path, reason: "x" }],
    });
    for (const [input, error] of [
      [{ ...fixture, chapters: [] }, /chapters/],
      [withStops(), /stops/],
      [withStops({ ...first, extra: 1 }), /extra/],
      [
        withStops(first!, { ...first }),
        /^chapters\[0\]\.stops\[1\] \(sample\.ts, after, L2–L3\): .*chapters\[0\]\.stops\[0\]$/,
      ],
      [
        withStops({ ...first, end: 99 }),
        /^chapters\[0\]\.stops\[0\] \(sample\.ts, after, L2–L99\): .*3 lines/,
      ],
      [
        withStops({ ...first, start: 3, end: 2 }),
        /stops\[0\] .*\[3, 2\] ends before/,
      ],
      [
        withStops({ ...first, end: 2 }),
        /^chapters\[0\]\.stops\[0\] \(sample\.ts, after, L2\): no changed line.*after side: L3$/,
      ],
      [
        withStops({ ...first, path: "nope.ts" }),
        /^chapters\[0\]\.stops\[0\] \(nope\.ts, after, L2–L3\): .*did not change/,
      ],
      [{ ...fixture, omissions: [] }, /Uncovered changed paths.*: other\.txt$/],
      [
        { ...fixture, omissions: [omitted, omitted] },
        /^omissions\[1\] \(other\.txt\): .*omissions\[0\]$/,
      ],
      [
        omitting("unchanged.ts"),
        /^omissions\[1\] \(unchanged\.ts\): .*did not change/,
      ],
      [
        omitting("sample.ts"),
        /^chapters\[0\]\.stops\[0\] \(sample\.ts, .*also omissions\[1\]/,
      ],
    ] as const)
      await assert.rejects(buildTour(input, base, head), { message: error });
    git(repo.path, "switch", "-q", "--detach", base);
    const main = await commitFiles(repo.path, { later: "main\n" }, "main");
    git(repo.path, "switch", "-q", "--detach", head);
    git(repo.path, "update-ref", "refs/remotes/origin/main", main);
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
    assert.equal(output.baseTip, main);
    assert.equal(
      output.body,
      readFileSync(".scratch/artifact/code-tour.html", "utf8"),
    );
    const input = ".scratch/artifact/code-tour.json";
    for (const [content, error] of [
      ["{}", /chapters/],
      ["{ bad", /^\.scratch\/artifact\/code-tour\.json: .*JSON/],
      [null, /^\.scratch\/artifact\/code-tour\.json: ENOENT/],
    ] as const) {
      if (content === null) rmSync(input);
      else writeFileSync(input, content);
      const refused = spawnSync(process.execPath, [cli, "code-tour", "build"], {
        cwd: repo.path,
        encoding: "utf8",
      });
      assert.equal(refused.status, 1);
      assert.match(refused.stderr, error);
      assert.match(refused.stderr, /code-tour build --help/);
    }
    const help = spawnSync(
      process.execPath,
      [cli, "code-tour", "build", "--help"],
      { cwd: repo.path, encoding: "utf8" },
    );
    assert.equal(help.status, 0, help.stderr);
    assert.match(help.stdout, /omissions\[\]/);
  } finally {
    process.chdir(original);
  }
});

test("code rows keep one font size on long lines: no iOS autosizing or zoom lock, spans inherit the font", async () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "code-tour-font-"));
  initRepository(repo.path);
  const file = { path: "other.txt", reason: "Separate" };
  const base = await commitFiles(repo.path, { "sample.ts": "a\n" }, "base");
  const head = await commitFiles(
    repo.path,
    { "sample.ts": "a\nb\nc\n", [file.path]: "new\n" },
    "head",
  );
  const original = process.cwd();
  process.chdir(repo.path);
  try {
    const html = await buildTour({ ...fixture, omissions: [file] }, base, head);
    assert.match(html, /\.code\s*\{[^}]*-webkit-text-size-adjust:\s*100%/);
    assert.match(html, /\.code \.line code span[^{}]*\{[^}]*font:\s*inherit/);
    assert.equal(html.match(/-webkit-text-size-adjust:/g)?.length, 1);
    assert.doesNotMatch(html, /user-scalable|maximum-scale/);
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
    assert.match(html, /from old.ts/);
    assert.match(html, /from original.txt/);
    assert.match(html, /class="line del"/);
    assert.match(html, /class="line add"/);
    for (const name of ["binary.bin", "link.txt"])
      assert.match(treeRow(html, name), />non-text</);
    assert.match(html, /removed without newline/);
    const [renamed, deleted] = input.chapters[0]!.stops;
    const before = await buildTour(
      {
        ...input,
        chapters: [
          {
            ...input.chapters[0],
            stops: [{ ...renamed, side: "before" }, deleted],
          },
        ],
      },
      base,
      head,
    );
    assert.match(before, new RegExp(`/blob/${base}/old.ts#L5"`));
    const stopping = (change: object, omissions = input.omissions) => ({
      ...input,
      chapters: [{ ...input.chapters[0], stops: [{ ...deleted, ...change }] }],
      omissions,
    });
    for (const [refusedInput, error] of [
      [
        { ...input, omissions: [] },
        /Uncovered changed paths.*: binary\.bin, copy\.txt, link\.txt$/,
      ],
      [
        stopping({ side: "after" }),
        /stops\[0\] \(removed\.txt, after, L1\): no after source: use side "before"/,
      ],
      [
        stopping({ path: "old.ts" }),
        /stops\[0\] \(old\.ts, .*renamed to new\.ts/,
      ],
      [
        {
          ...input,
          omissions: [...input.omissions, { path: "old.ts", reason: "x" }],
        },
        /^omissions\[3\] \(old\.ts\): .*renamed to new\.ts/,
      ],
      [
        stopping({ path: "binary.bin" }, input.omissions.slice(1)),
        /stops\[0\] \(binary\.bin, before, .*binary file or symlink/,
      ],
      [
        stopping(
          { path: "binary.bin", side: "after" },
          input.omissions.slice(1),
        ),
        /stops\[0\] \(binary\.bin, .*binary file or symlink/,
      ],
    ] as const)
      await assert.rejects(buildTour(refusedInput, base, head), {
        message: error,
      });
  } finally {
    process.chdir(original);
  }
});

test("Code Tour renders non-contiguous source, exact omissions and scoped annotations", async () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "code-tour-notes-"));
  initRepository(repo.path);
  const lines = Array.from({ length: 14 }, (_, i) => `const line${i + 1} = 1;`);
  lines[6] = "const hiddenBefore = 1;";
  const changed = [...lines];
  changed[1] = "const line2 = 2;";
  changed[6] = "const hiddenAfter = 2;";
  changed[11] = "const line12 = 2;";
  const base = await commitFiles(
    repo.path,
    { "sample.ts": lines.join("\n") + "\n" },
    "base",
  );
  const head = await commitFiles(
    repo.path,
    { "sample.ts": changed.join("\n") + "\n" },
    "head",
  );
  const original = process.cwd();
  process.chdir(repo.path);
  try {
    const {
      start: _start,
      end: _end,
      ...stop
    } = fixture.chapters[0]!.stops[0]!;
    const notes = {
      ...stop,
      ranges: [
        [1, 3],
        [11, 13],
      ],
      annotations: [
        {
          range: [1, 2],
          variant: "NOTE",
          outline: true,
          text: "<script>primary</script>",
        },
        {
          range: [2, 2],
          variant: "TIP",
          outline: false,
          text: "Secondary",
        },
        {
          range: [11, 11],
          variant: "CAUTION",
          outline: true,
          text: "Destructive",
        },
        { range: [12, 13], variant: "WARNING", text: "Warning" },
        { range: [13, 13], variant: "IMPORTANT", text: "Important" },
      ],
    };
    const input = {
      ...fixture,
      chapters: [{ title: "Notes", intro: "Review", stops: [notes] }],
      omissions: [],
    };
    const html = await buildTour(input, base, head);
    assert.match(
      html,
      new RegExp(
        `/blob/${head}/sample.ts#L4-L10">L4–L10</a> · 7 after source lines omitted · \\+1 / −1 hidden diff rows`,
      ),
    );
    assert.match(html, new RegExp(`/blob/${head}/sample.ts#L1-L2">L1–L2</a>`));
    assert.match(html, new RegExp(`/blob/${head}/sample.ts#L11">L11</a>`));
    assert.doesNotMatch(html, /hiddenBefore|hiddenAfter/);
    assert.match(html, /&lt;script&gt;primary&lt;\/script&gt;/);
    assert.equal(html.split("<script>").length - 1, 1);
    assert.equal((html.match(/<aside id=/g) ?? []).length, 5);
    assert.equal(
      (
        html.match(
          /class="line [^"]*annotation-outline annotation-note[^"]*"/g,
        ) ?? []
      ).length,
      2,
    );
    assert.equal(
      (
        html.match(
          /class="line [^"]*annotation-outline annotation-caution[^"]*"/g,
        ) ?? []
      ).length,
      1,
    );
    assert.doesNotMatch(
      html,
      /class="line [^"]*annotation-outline annotation-(?:tip|warning|important)[^"]*"/,
    );
    assert.match(
      html,
      /aria-describedby="chapter-1-stop-1-annotation-1 chapter-1-stop-1-annotation-2"/,
    );
    assert.match(html, /<code><span[^>]*>const<\/span>.*line12/);
    const ranges = (second: number[]) => ({
      ...notes,
      ranges: [[1, 3], second],
    });
    const annotated = (...annotations: object[]) => ({
      ...notes,
      annotations: annotations.map((a) => ({
        variant: "NOTE",
        text: "x",
        ...a,
      })),
    });
    for (const [refusedStop, error] of [
      [{ ...notes, start: 1, end: 3 }, /either start\/end/],
      [
        ranges([4, 6]),
        /^chapters\[0\]\.stops\[0\] \(sample\.ts, after, L1–L3, L4–L6\): range \[4, 6\] .*after line 4/,
      ],
      [ranges([11, 15]), /range \[11, 15\] .*14 lines/],
      [
        annotated({ range: [2, 11] }),
        /^chapters\[0\]\.stops\[0\]\.annotations\[0\] \(sample\.ts, after, L2–L11\): .*: L1–L3, L11–L13$/,
      ],
      [annotated({ range: [3, 2] }), /annotations\[0\] .*ends before/],
      [annotated({ range: [1, 2], variant: "primary" }), /variant/],
      [
        annotated(
          { range: [1, 2], outline: true },
          { range: [2, 2], outline: true },
        ),
        /^chapters\[0\]\.stops\[0\]\.annotations\[1\] \(sample\.ts, after, L2\): .*annotations\[0\] at L2$/,
      ],
    ] as const)
      await assert.rejects(
        buildTour(
          {
            ...input,
            chapters: [{ ...input.chapters[0], stops: [refusedStop] }],
          },
          base,
          head,
        ),
        { message: error },
      );
    const before = await buildTour(
      {
        ...input,
        chapters: [
          { ...input.chapters[0], stops: [{ ...notes, side: "before" }] },
        ],
      },
      base,
      head,
    );
    assert.match(
      before,
      new RegExp(
        `/blob/${base}/sample.ts#L4-L10">L4–L10</a> · 7 before source lines omitted`,
      ),
    );
  } finally {
    process.chdir(original);
  }
});

test("Code Tour marks absent source context between Git hunks even for contiguous input", async () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "code-tour-gap-"));
  initRepository(repo.path);
  const lines = Array.from({ length: 50 }, (_, i) => `const line${i + 1} = 1;`);
  const changed = [...lines];
  changed[1] = "const line2 = 2;";
  changed[39] = "const line40 = 2;";
  const base = await commitFiles(
    repo.path,
    { "sample.ts": lines.join("\n") + "\n" },
    "base",
  );
  const head = await commitFiles(
    repo.path,
    { "sample.ts": changed.join("\n") + "\n" },
    "head",
  );
  const original = process.cwd();
  process.chdir(repo.path);
  try {
    const stop = { ...fixture.chapters[0]!.stops[0]!, start: 1, end: 40 };
    const input = {
      ...fixture,
      chapters: [{ title: "Gap", intro: "Review", stops: [stop] }],
      omissions: [],
    };
    const html = await buildTour(input, base, head);
    assert.match(
      html,
      new RegExp(
        `/blob/${head}/sample.ts#L6-L36">L6–L36</a> · 31 after source lines omitted · \\+0 / −0 hidden diff rows`,
      ),
    );
    assert.doesNotMatch(html, /line15/);
    const trailing = await buildTour(
      {
        ...input,
        chapters: [{ ...input.chapters[0], stops: [{ ...stop, end: 30 }] }],
      },
      base,
      head,
    );
    assert.match(trailing, new RegExp(`/blob/${head}/sample.ts#L6-L30">`));
    await assert.rejects(
      buildTour(
        {
          ...input,
          chapters: [
            {
              ...input.chapters[0],
              stops: [
                {
                  ...stop,
                  annotations: [
                    {
                      range: [15, 15],
                      variant: "NOTE",
                      text: "Absent context",
                    },
                  ],
                },
              ],
            },
          ],
        },
        base,
        head,
      ),
      {
        message:
          /annotations\[0\] \(sample\.ts, after, L15\): .*L1–L5, L37–L40$/,
      },
    );
  } finally {
    process.chdir(original);
  }
});

test("Code Tour branch tree preserves real Git rename and copy identity and escapes old paths", async () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "code-tour-tree-"));
  initRepository(repo.path);
  const old = "old/<bad>&.ts";
  const pure = "new/pure.ts";
  const modified = "new/modified.ts";
  const exact = "const exactRename = true;\n";
  const lines = Array.from(
    { length: 10 },
    (_, i) => `const original${i} = 100;`,
  );
  const base = await commitFiles(
    repo.path,
    {
      [old]: exact,
      "old/modified.ts": lines.join("\n") + "\n",
      "removed.txt": "deleted text\n",
      "original.txt": "a distinct copy source\n",
    },
    "base",
  );
  mkdirSync(join(repo.path, "new"));
  renameSync(join(repo.path, old), join(repo.path, pure));
  renameSync(join(repo.path, "old/modified.ts"), join(repo.path, modified));
  rmSync(join(repo.path, "removed.txt"));
  lines[9] = "const original9 = 200;";
  const head = await commitFiles(
    repo.path,
    {
      [modified]: lines.join("\n") + "\n",
      "new/copy.txt": "a distinct copy source\n",
      "new/added.txt": "entirely new source\n",
    },
    "head",
  );
  const original = process.cwd();
  process.chdir(repo.path);
  try {
    const entries = changedFiles(base, head);
    assert.equal(entries.length, 5);
    const raw = entries.find((entry) => entry.path === modified)!;
    assert.match(raw.status, /^R0\d{2}$/);
    assert.equal(entries.find((entry) => entry.path === pure)?.status, "R100");
    assert.equal(
      git(repo.path, "rev-parse", `${base}:${old}`),
      git(repo.path, "rev-parse", `${head}:${pure}`),
    );
    const input = {
      title: "Tree",
      summary: "Paths",
      risks: [],
      chapters: [
        {
          title: "Changes",
          intro: "Review",
          stops: [
            {
              title: "Modified rename",
              detail: "Actual changed source",
              path: modified,
              side: "after",
              start: 10,
              end: 10,
            },
            {
              title: "Deleted",
              detail: "Removed source",
              path: "removed.txt",
              side: "before",
              start: 1,
              end: 1,
            },
          ],
        },
      ],
      omissions: [
        { path: pure, reason: "Identical blob" },
        { path: "new/copy.txt", reason: "Identical copy" },
        { path: "new/added.txt", reason: "Separate" },
      ],
    };
    const html = await buildTour(input, base, head);
    assert.match(html, /Changed files \(5\)/);
    const pureRow = treeRow(html, "pure.ts");
    assert.match(pureRow, />from old\/&lt;bad&gt;&amp;.ts</);
    assert.match(pureRow, />\+0 \/ -0</);
    assert.match(pureRow, />R100</);
    assert.doesNotMatch(pureRow, /<a /);
    const modifiedRow = treeRow(html, "modified.ts");
    assert.match(modifiedRow, /<a href="#chapter-1-stop-1"/);
    assert.match(modifiedRow, />from old\/modified.ts</);
    assert.ok(modifiedRow.includes(`>R${Number(raw.status.slice(1))}<`));
    assert.match(html, /class="file-status status-C">C100<\/span>/);
    assert.match(html, /class="file-status status-D">D<\/span>/);
    assert.match(html, /class="file-status status-A">A<\/span>/);
    assert.doesNotMatch(html, /<bad>/);
    assert.equal((html.match(/class="tree-file"/g) ?? []).length, 5);
    assert.equal((html.match(/class="file-status status-R"/g) ?? []).length, 2);
    const pureStop = {
      ...input.chapters[0]!.stops[0]!,
      path: pure,
      start: 1,
      end: 1,
    };
    await assert.rejects(
      buildTour(
        {
          ...input,
          chapters: [
            {
              ...input.chapters[0],
              stops: [...input.chapters[0]!.stops, pureStop],
            },
          ],
          omissions: input.omissions.slice(1),
        },
        base,
        head,
      ),
      {
        message:
          /stops\[2\] \(new\/pure\.ts, after, L1\): no Git diff rows.*no changed lines/,
      },
    );
  } finally {
    process.chdir(original);
  }
});

test("Code Tour bounds an excerpt, keeps adjacent rows and encodes links", async () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "code-tour-limits-"));
  initRepository(repo.path);
  const file = "limits #1.ts";
  const lines = (value: number) =>
    Array.from({ length: 201 }, (_, i) => `const v${i} = ${value};`).join(
      "\n",
    ) + "\n";
  const base = await commitFiles(repo.path, { [file]: lines(1) }, "base");
  const head = await commitFiles(repo.path, { [file]: lines(2) }, "head");
  const original = process.cwd();
  process.chdir(repo.path);
  try {
    const tour = (side: string, start: number, end: number) =>
      buildTour(
        {
          ...fixture,
          chapters: [
            {
              ...fixture.chapters[0],
              stops: [
                {
                  ...fixture.chapters[0]!.stops[0],
                  path: file,
                  side,
                  start,
                  end,
                },
              ],
            },
          ],
          omissions: [],
        },
        base,
        head,
      );
    await assert.rejects(tour("after", 1, 201), {
      message: /stops\[0\] .*201 source lines selected; the limit is 200/,
    });
    await assert.rejects(tour("after", 1, 200), {
      message: /stops\[0\] .*401 diff rows; the limit is 400/,
    });
    const html = await tour("before", 201, 201);
    assert.equal(html.split('class="line add"').length - 1, 201);
    assert.ok(html.includes(`/blob/${base}/limits%20%231.ts#L201"`));
  } finally {
    process.chdir(original);
  }
});

test("Code Tour hints at changed lines on either side and shortens long lists", async () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "code-tour-runs-"));
  initRepository(repo.path);
  const lines = Array.from({ length: 100 }, (_, i) => `const v${i} = 1;`);
  const changed = lines.map((line, i) =>
    i % 10 === 0 ? line.replace("1", "2") : line,
  );
  const base = await commitFiles(
    repo.path,
    { "sample.ts": lines.join("\n") + "\n", "added.txt": "a\n" },
    "base",
  );
  const head = await commitFiles(
    repo.path,
    { "sample.ts": changed.join("\n") + "\n", "added.txt": "a\nb\n" },
    "head",
  );
  const original = process.cwd();
  process.chdir(repo.path);
  try {
    const [chapter] = fixture.chapters;
    const stop = chapter!.stops[0]!;
    for (const [change, omitted, error] of [
      [{}, "added.txt", /L1, L11, L21, L31, L41, L51, L61, L71 and 2 more$/],
      [
        { path: "added.txt", side: "before", start: 1, end: 1 },
        "sample.ts",
        /no changed line covered; changed lines on the after side: L2$/,
      ],
    ] as const)
      await assert.rejects(
        buildTour(
          {
            ...fixture,
            chapters: [{ ...chapter, stops: [{ ...stop, ...change }] }],
            omissions: [{ path: omitted, reason: "x" }],
          },
          base,
          head,
        ),
        { message: error },
      );
  } finally {
    process.chdir(original);
  }
});
