import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { test } from "node:test";

async function makeDirectory(t) {
  await mkdir(".scratch", { recursive: true });
  const directory = await mkdtemp(join(".scratch", "oxlint-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

function lint(path) {
  const { status, stdout, stderr, error } = spawnSync(
    process.execPath,
    [
      "node_modules/oxlint/bin/oxlint",
      "--no-ignore=vcs",
      "--deny-warnings",
      "--format=json",
      path,
    ],
    { encoding: "utf8" },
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
    "next-line.ts":
      "// oxlint-disable-next-line local/no-comments\nexport const a = 1;\n",
    "later-block.ts": "export const a = 1;\n/* oxlint-disable */\n",
    "later-line.ts":
      "export const a = 1;\nexport const b = 1; // oxlint-disable-line\n",
    "enable.ts": "export const a = 1;\n/* oxlint-enable */\n",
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
