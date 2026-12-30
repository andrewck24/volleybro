import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";

async function makeDirectory(t) {
  await mkdir(".scratch", { recursive: true });
  const directory = await mkdtemp(join(".scratch", "oxlint-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

function lint(path, cwd = process.cwd()) {
  const { status, stdout, stderr, error } = spawnSync(
    process.execPath,
    [
      resolve("node_modules/oxlint/bin/oxlint"),
      "--no-ignore=vcs",
      "--deny-warnings",
      "--format=json",
      path,
    ],
    { cwd, encoding: "utf8" },
  );
  assert.ifError(error);
  assert.equal(status, 1, stderr);
  return JSON.parse(stdout).diagnostics;
}

test("Oxlint runs every JavaScript plugin on a matching file", async (t) => {
  const directory = await makeDirectory(t);

  const tests = join(directory, "__tests__");
  await mkdir(tests);
  const sample = join(tests, "plugin-probe.stories.tsx");
  await writeFile(
    sample,
    `import { screen } from "@testing-library/react";

const meta = { title: "Lint/Plugin probe" };
export default meta;

export function Probe() {
  screen.debug();
  window.location.assign("/home");
  return <span>Probe</span>;
}

// Comment probe
`,
  );

  const diagnostics = lint(sample);
  assert.deepEqual(diagnostics.map(({ code }) => code).sort(), [
    "local(no-comments)",
    "next(no-location-assign-relative-destination)",
    "storybook(use-storybook-testing-library)",
    "testing-library(no-debugging-utils)",
  ]);
});

test("a directive cannot turn off the rule that forbids comments", async (t) => {
  const directory = await makeDirectory(t);

  const samples = {
    "block.ts": "/* oxlint-disable */\nexport const a = 1;\n",
    "named.ts": "/* oxlint-disable local/no-comments */\nexport const a = 1;\n",
    "same-line.ts": "export const a = 1; // oxlint-disable-line\n",
    "later-block.ts": "export const a = 1;\n/* oxlint-disable */\n",
    "later-line.ts":
      "export const a = 1;\nexport const b = 1; // oxlint-disable-line\n",
    "eslint.ts": "/* eslint-disable */\nexport const a = 1;\n",
  };
  for (const [name, source] of Object.entries(samples))
    await writeFile(join(directory, name), source);

  const reports = lint(directory).map(({ code, filename }) => [
    basename(filename),
    code,
  ]);
  assert.deepEqual(
    reports.sort(),
    Object.keys(samples)
      .sort()
      .map((name) => [name, "local(no-comments)"]),
  );
});

test("import boundaries refuse forbidden dependencies and allow permitted ones", async (t) => {
  const fixture = await makeDirectory(t);
  await copyFile(".oxlintrc.json", join(fixture, ".oxlintrc.json"));
  await mkdir(join(fixture, "scripts"));
  await copyFile(
    "scripts/lint-local-plugin.js",
    join(fixture, "scripts/lint-local-plugin.js"),
  );

  const rows = [
    {
      files: ["src/entities/package.ts"],
      exempt: [
        "src/entities/package.test.ts",
        "src/entities/__tests__/package.ts",
      ],
      refused: [
        'import database from "mongoose"; export { database };',
        'export { default } from "@scope/package";',
        'import { readFile } from "node:fs"; export { readFile };',
        'import type { Connection } from "mongoose"; export type Probe = Connection;',
        'export { default } from "@/lib/something";',
        'export { default } from "../infrastructure/something";',
        'export const load = () => import("mongoose");',
      ],
      allowed: [
        'export { MoveType } from "@/entities/game";',
        'export { MoveType } from "./game";',
      ],
    },
    {
      files: ["src/shared/probe.ts"],
      refused: ['export { default } from "@/infrastructure/database";'],
      allowed: ['export { MoveType } from "@/entities/game";'],
    },
    {
      files: ["src/applications/probe.ts"],
      refused: ['export { default } from "@/interface/controller";'],
      allowed: ['export { MoveType } from "@/entities/game";'],
    },
    {
      files: [
        "src/infrastructure/probe.ts",
        "src/interface/probe.ts",
        "src/app/api/probe.ts",
        "src/proxy.ts",
      ],
      refused: ['export { default } from "@/components/probe";'],
      allowed: ['export { default } from "@/applications/probe";'],
    },
    {
      files: [
        "src/lib/probe.ts",
        "src/hooks/probe.ts",
        "src/components/probe.ts",
      ],
      refused: ['export { default } from "@/interface/controller";'],
      allowed: ['export { MoveType } from "@/entities/game";'],
    },
    {
      files: [
        "src/components/team/players/create-form.tsx",
        "src/components/team/players/edit-form.tsx",
      ],
      refused: [
        'export { default } from "@/interface/controller";',
        'export { default } from "@/applications/probe";',
      ],
      allowed: ['export { default } from "@/interface/validations/player";'],
    },
  ];
  const expected = [];
  for (const { files, refused, allowed, exempt = [] } of rows) {
    for (const file of files) {
      const path = join(fixture, file);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, [...refused, ...allowed].join("\n") + "\n");
      expected.push(
        ...refused.map((_, index) => [
          file,
          index + 1,
          "eslint(no-restricted-imports)",
        ]),
      );
    }
    for (const file of exempt) {
      const path = join(fixture, file);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, 'export { default } from "mongoose";\n');
    }
  }

  const reports = lint("src", fixture).map(({ code, filename, labels }) => [
    relative(resolve(fixture), resolve(fixture, filename)),
    labels[0].span.line,
    code,
  ]);
  assert.deepEqual(reports.sort(), expected.sort());
});
