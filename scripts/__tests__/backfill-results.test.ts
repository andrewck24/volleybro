import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(
  new URL("../backfill-results.ts", import.meta.url),
);

test("loads the app's domain function and refuses to run without a database", () => {
  const { MONGODB_URI: _uri, ...env } = process.env;

  const run = spawnSync(
    process.execPath,
    ["--experimental-transform-types", script],
    { env, encoding: "utf8" },
  );

  assert.equal(run.status, 1);
  assert.match(run.stderr, /Set MONGODB_URI/);
});
