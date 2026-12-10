import assert from "node:assert/strict";
import test from "node:test";

import { assertPairSizes, assertSixPlayerLineup } from "../capture/index.ts";
import { install } from "../capture/mongo-guard.ts";

function guardedConnection() {
  const sent: string[] = [];
  const events: { kind: string }[] = [];
  const prototype = {
    command: async (_ns: unknown, command: object) => {
      sent.push(Object.keys(command)[0]!);
      return { ok: 1, cursor: { firstBatch: [] } };
    },
  };
  install(prototype, (event) => events.push(event as { kind: string }), {
    serialize: () => new Uint8Array(),
  });
  return { prototype, sent, events };
}

test("guard rejects writes before they are sent and allows reads", async () => {
  const { prototype, sent, events } = guardedConnection();

  await prototype.command({}, { find: "games", filter: {} });
  await assert.rejects(
    prototype.command({}, { insert: "games", documents: [{}] }),
    /rejected MongoDB command "insert"/,
  );
  await assert.rejects(
    prototype.command({}, { createIndexes: "games", indexes: [] }),
    /rejected MongoDB command "createIndexes"/,
  );
  await assert.rejects(
    prototype.command({}, { aggregate: "games", pipeline: [{ $out: "x" }] }),
  );

  assert.deepEqual(sent, ["find"]);
  assert.deepEqual(
    events.map((event) => event.kind),
    ["mongo-read", "mongo-rejected", "mongo-rejected", "mongo-rejected"],
  );
});

test("guard answers a session refresh without sending the write", async () => {
  const { prototype, sent } = guardedConnection();

  const reply = (await prototype.command(
    {},
    {
      findAndModify: "sessions",
      query: { token: "t" },
      update: { $set: { a: 1 } },
    },
  )) as { ok: number };

  assert.equal(reply.ok, 1);
  assert.deepEqual(sent, ["find"]);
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
