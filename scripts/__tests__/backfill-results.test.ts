import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(
  new URL("../backfill-results.ts", import.meta.url),
);

test("loads the app's domain function and refuses to run without a database", () => {
  const { MIGRATION_MONGODB_URI: _uri, ...inherited } = process.env;
  const env = { ...inherited, MONGODB_URI: "mongodb://127.0.0.1:1/none" };

  const run = spawnSync(
    process.execPath,
    ["--experimental-transform-types", script],
    { env, encoding: "utf8" },
  );

  assert.equal(run.status, 1);
  assert.match(run.stderr, /Set MIGRATION_MONGODB_URI/);
});
