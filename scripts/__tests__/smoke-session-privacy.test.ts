import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

test("smoke session failures do not disclose either account address", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "smoke-privacy-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  symlinkSync(resolve("node_modules"), join(dir, "node_modules"), "dir");
  const source = readFileSync("test/e2e/session.e2e.ts", "utf8").replace(
    'from "@playwright/test"',
    'from "./fake-page"',
  );
  writeFileSync(join(dir, "session.e2e.ts"), source);
  writeFileSync(join(dir, "env.ts"), readFileSync("test/e2e/env.ts"));
  writeFileSync(
    join(dir, "playwright.config.cjs"),
    'module.exports = { testDir: ".", testMatch: "*.e2e.ts", workers: 1 };',
  );
  writeFileSync(
    join(dir, "fake-page.ts"),
    `import { test as base } from "@playwright/test";
export { expect } from "@playwright/test";
export const test = base.extend({
  page: async ({}, use) => {
    const previous = globalThis.fetch;
    globalThis.fetch = async () => Response.json({ user: { email: process.env.FIXTURE_EMAIL } });
    try { await use({ goto: async () => {}, evaluate: async (fn) => fn() }); }
    finally { globalThis.fetch = previous; }
  },
});`,
  );
  const expected = "expected@example.invalid";
  const actual = "different@example.invalid";
  const report = join(dir, "report.json");
  const result = spawnSync(
    process.execPath,
    [
      "node_modules/@playwright/test/cli.js",
      "test",
      "session.e2e.ts",
      "--grep",
      "session is valid",
      "--reporter",
      "line,json",
    ],
    {
      cwd: dir,
      encoding: "utf8",
      env: {
        ...process.env,
        SMOKE_USER_EMAIL: expected,
        FIXTURE_EMAIL: actual,
        PLAYWRIGHT_JSON_OUTPUT_NAME: report,
      },
    },
  );
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Session must belong to the smoke account/);
  const output = result.stdout + result.stderr + readFileSync(report, "utf8");
  assert.ok(!output.includes(expected));
  assert.ok(!output.includes(actual));
});
