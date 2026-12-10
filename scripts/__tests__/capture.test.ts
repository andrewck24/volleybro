import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import { assertPairSizes, assertSixPlayerLineup } from "../capture/checks.ts";

const guard = fileURLToPath(
  new URL("../capture/mongo-guard.ts", import.meta.url),
);

const driverConnection = `
exports.Connection = class Connection {
  async command(_ns, command) {
    globalThis.sent.push(Object.keys(command)[0]);
    return { ok: 1, cursor: { firstBatch: [] } };
  }
  exhaustCommand() {}
};
`;

const client = `
globalThis.sent = [];
const { Connection } = require("mongodb/lib/cmap/connection.js");
const connection = new Connection();
const attempt = async (command) => {
  try {
    await connection.command({}, command);
    return "sent";
  } catch (error) {
    return error.message;
  }
};
(async () => {
  const results = {
    find: await attempt({ find: "games" }),
    insert: await attempt({ insert: "games", documents: [{}] }),
    createIndexes: await attempt({ createIndexes: "games", indexes: [] }),
    merge: await attempt({ aggregate: "games", pipeline: [{ $merge: "x" }] }),
    deleteSession: await attempt({ delete: "sessions", deletes: [] }),
    refresh: await attempt({
      findAndModify: "sessions",
      query: { token: "t" },
      update: { $set: { a: 1 } },
    }),
  };
  const server = require("node:http").createServer((_request, response) => response.end());
  server.listen(0, async () => {
    await fetch("http://localhost:" + server.address().port + "/", { method: "POST" });
    server.close();
    console.log(JSON.stringify({ results, sent: globalThis.sent }));
  });
})();
`;

function runGuarded(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), "capture-guard-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const driver = join(directory, "node_modules/mongodb");
  mkdirSync(join(driver, "lib/cmap"), { recursive: true });
  writeFileSync(
    join(driver, "package.json"),
    '{"name":"mongodb","version":"0.0.0"}',
  );
  writeFileSync(
    join(driver, "index.js"),
    "exports.BSON = { serialize: () => new Uint8Array() };",
  );
  writeFileSync(join(driver, "lib/cmap/connection.js"), driverConnection);
  writeFileSync(join(directory, "client.cjs"), client);
  const log = join(directory, "guard.log");
  const run = spawnSync(process.execPath, ["--import", guard, "client.cjs"], {
    cwd: directory,
    env: { ...process.env, CAPTURE_GUARD_LOG: log },
    encoding: "utf8",
  });
  assert.equal(run.status, 0, run.stderr);
  const events = readFileSync(log, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as { kind: string });
  return { ...JSON.parse(run.stdout), events };
}

test("preloaded guard rejects writes before they are sent and allows reads", (t) => {
  const { results, sent, events } = runGuarded(t);

  assert.equal(results.find, "sent");
  for (const command of ["insert", "createIndexes", "merge", "deleteSession"]) {
    assert.match(results[command], /capture guard rejected/);
  }
  assert.equal(results.refresh, "sent");
  assert.ok(
    sent.every((name: string) => name === "find"),
    `only reads reach the connection, got ${sent}`,
  );
  const count = (kind: string) =>
    events.filter((event: { kind: string }) => event.kind === kind).length;
  assert.equal(count("mongo-rejected"), 4);
  assert.equal(count("mongo-refresh"), 1);
  assert.equal(
    events.filter((event: { kind: string }) => event.kind === "http-non-get")
      .length,
    1,
  );
});

const png = (width: number, height: number) => {
  const image = Buffer.alloc(24);
  image.write("\x89PNG", 0, "latin1");
  image.writeUInt32BE(width, 16);
  image.writeUInt32BE(height, 20);
  return image;
};

test("pair check fails when Before and After differ in pixel size", () => {
  assertPairSizes([
    { name: "a", before: png(780, 1688), after: png(780, 1688) },
  ]);
  assert.throws(
    () =>
      assertPairSizes([
        { name: "a", before: png(780, 1688), after: png(780, 1700) },
      ]),
    /a: 780x1688 before, 780x1700 after/,
  );
});

test("six-player check fails unless the set has six starters", () => {
  const set = (ids: (string | null)[]) => ({
    sets: [{ lineups: { home: { starting: ids.map((id) => ({ id })) } } }],
  });
  assertSixPlayerLineup(set(["1", "2", "3", "4", "5", "6"]), 0);
  assert.throws(
    () => assertSixPlayerLineup(set(["1", "2", "3", "4", "5", null]), 0),
    /5 starting players/,
  );
  assert.throws(() => assertSixPlayerLineup(set([]), 1), /no set 1 lineup/);
});
