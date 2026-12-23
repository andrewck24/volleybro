import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

test("Oxlint runs every JavaScript plugin on a matching file", async (t) => {
  await mkdir(".scratch", { recursive: true });
  const directory = await mkdtemp(join(".scratch", "oxlint-"));
  t.after(() => rm(directory, { recursive: true, force: true }));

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

  const { status, stdout, stderr, error } = spawnSync(
    process.execPath,
    [
      "node_modules/oxlint/bin/oxlint",
      "--no-ignore=vcs",
      "--deny-warnings",
      "--format=json",
      sample,
    ],
    { encoding: "utf8" },
  );
  assert.ifError(error);
  assert.equal(status, 1, stderr);
  const { diagnostics } = JSON.parse(stdout);
  assert.deepEqual(diagnostics.map(({ code }) => code).sort(), [
    "local(no-comments)",
    "next(no-location-assign-relative-destination)",
    "storybook(use-storybook-testing-library)",
    "testing-library(no-debugging-utils)",
  ]);
});
