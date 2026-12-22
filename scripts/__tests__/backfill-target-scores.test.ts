import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";

import { MongoClient, ObjectId, type Collection } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";

const SCRIPT = path.resolve(
  import.meta.dirname,
  "../migrations/backfill-target-scores.ts",
);
const ENTRY_TYPE_RALLY = "Rally";

type StoredSet = {
  win?: boolean | null;
  targetScore?: number;
  ver?: number;
  entries: object[];
};

const storedSet = (
  home: number,
  away: number,
  win: boolean | null,
  extra: Partial<StoredSet> = {},
): StoredSet => ({
  win,
  entries: [
    {
      type: ENTRY_TYPE_RALLY,
      id: randomUUID(),
      seq: 0,
      win: home > away,
      home: { score: home },
      away: { score: away },
    },
  ],
  ...extra,
});

const storedGame = (
  setCount: number,
  win: boolean | null,
  sets: StoredSet[],
  scoring: object = {},
) => ({
  _id: new ObjectId(),
  win,
  info: { scoring: { setCount, decidingSetPoints: 15, ...scoring } },
  sets,
});

type StoredGame = ReturnType<typeof storedGame>;

describe("backfilling target scores", () => {
  let server: MongoMemoryServer;
  let client: MongoClient;
  let games: Collection<StoredGame>;
  let uri: string;

  const run = (...args: string[]) =>
    new Promise<{ code: number; output: string }>((resolve) => {
      execFile(
        process.execPath,
        [SCRIPT, ...args],
        { env: { ...process.env, MIGRATION_MONGODB_URI: uri } },
        (error, stdout, stderr) =>
          resolve({
            code: error ? Number(error.code) : 0,
            output: stdout + stderr,
          }),
      );
    });
  const targetsOf = async ({ _id }: StoredGame) => {
    const game = await games.findOne({ _id });
    return {
      match: (game!.info.scoring as { targetScore?: number }).targetScore,
      sets: game!.sets.map(({ targetScore }) => targetScore),
    };
  };
  const everything = () => games.find().sort({ _id: 1 }).toArray();

  before(async () => {
    server = await MongoMemoryServer.create({
      instance: { args: ["--setParameter", "enableTestCommands=1"] },
    });
  });
  after(async () => {
    await client?.close();
    await server?.stop();
  });
  beforeEach(async () => {
    await client?.close();
    const name = `backfill-${randomUUID()}`;
    uri = server.getUri(name);
    client = await new MongoClient(uri).connect();
    games = client.db(name).collection<StoredGame>("games");
  });

  it("gives each set the target that judges it today and leaves the rest as stored", async () => {
    const decided = storedGame(3, true, [
      storedSet(25, 20, true),
      storedSet(20, 25, false),
      storedSet(15, 13, true),
    ]);
    const unfinished = storedGame(3, null, [
      storedSet(25, 20, true),
      storedSet(21, 10, null),
    ]);
    const singleSet = storedGame(1, true, [storedSet(15, 9, true)]);
    const beyondCount = storedGame(1, true, [
      storedSet(15, 9, true),
      storedSet(16, 9, null),
    ]);
    const seeded = [decided, unfinished, singleSet, beyondCount];
    await games.insertMany(seeded);

    const { code, output } = await run("--apply");

    assert.equal(code, 0, output);
    assert.match(output, /results that would change 0/);
    assert.deepEqual(await targetsOf(decided), {
      match: 25,
      sets: [25, 25, 15],
    });
    assert.deepEqual(await targetsOf(unfinished), {
      match: 25,
      sets: [25, 25],
    });
    assert.deepEqual(await targetsOf(singleSet), { match: 15, sets: [15] });
    assert.deepEqual(await targetsOf(beyondCount), {
      match: 15,
      sets: [15, 25],
    });
    for (const game of seeded) {
      const stored = await games.findOne({ _id: game._id });
      assert.equal(stored!.win, game.win);
      assert.deepEqual(
        stored!.sets.map(({ win, entries }) => ({ win, entries })),
        game.sets.map(({ win, entries }) => ({ win, entries })),
      );
    }
  });

  it("keeps values that already exist and changes nothing on a second run", async () => {
    const game = storedGame(
      3,
      null,
      [storedSet(21, 19, true, { targetScore: 21 }), storedSet(5, 3, null)],
      { targetScore: 21 },
    );
    await games.insertOne(game);

    assert.equal((await run("--apply")).code, 0);
    assert.deepEqual(await targetsOf(game), { match: 21, sets: [21, 25] });

    const afterFirst = await everything();
    const second = await run("--apply");
    assert.equal(second.code, 0);
    assert.match(second.output, /set targets to fill +0/);
    assert.match(second.output, /match defaults to fill +0/);
    assert.deepEqual(await everything(), afterFirst);
  });

  it("writes nothing without --apply", async () => {
    await games.insertOne(storedGame(3, null, [storedSet(5, 3, null)]));
    const before = await everything();

    const { code, output } = await run();

    assert.equal(code, 0);
    assert.match(output, /set targets to fill +1/);
    assert.match(output, /results that would change 0/);
    assert.deepEqual(await everything(), before);
  });

  it("names the results that would change and writes nothing", async () => {
    const stale = storedGame(3, null, [storedSet(25, 20, null)]);
    const wrongMatch = storedGame(1, null, [storedSet(15, 9, true)]);
    const healthy = storedGame(3, null, [storedSet(5, 3, null)]);
    await games.insertMany([stale, wrongMatch, healthy]);
    const before = await everything();

    const { code, output } = await run("--apply");

    assert.equal(code, 1);
    assert.match(output, /results that would change 2/);
    assert.match(output, new RegExp(`match ${stale._id}, set 1`));
    assert.match(output, new RegExp(`match ${wrongMatch._id}\\n`));
    assert.doesNotMatch(output, new RegExp(String(healthy._id)));
    assert.deepEqual(await everything(), before);
  });

  it("fills a match that stores no format with the values the app reads for it", async () => {
    const game = {
      ...storedGame(3, null, [
        storedSet(25, 20, true),
        storedSet(20, 25, false),
        storedSet(3, 1, null),
      ]),
      info: {},
    } as unknown as StoredGame;
    await games.insertOne(game);

    assert.equal((await run("--apply")).code, 0);

    assert.deepEqual(await targetsOf(game), { match: 25, sets: [25, 25, 15] });
  });

  for (const { label, update, first, second } of [
    {
      label: "leaves a match whose format changes",
      update: { $set: { "info.scoring.setCount": 1 } },
      first: { match: undefined, sets: [undefined] },
      second: { match: 15, sets: [15] },
    },
    {
      label: "leaves a match whose set is written to",
      update: { $set: { "sets.0.ver": 1 } },
      first: { match: undefined, sets: [undefined] },
      second: { match: 25, sets: [25] },
    },
    {
      label: "misses a set that is added",
      update: { $push: { sets: storedSet(1, 0, null) } },
      first: { match: 25, sets: [25, undefined] },
      second: { match: 25, sets: [25, 25] },
    },
  ])
    it(`${label} while it runs and asks for another run`, async () => {
      const game = storedGame(3, null, [storedSet(5, 3, null)]);
      await games.insertOne(game);
      const admin = client.db("admin");
      const { count } = await admin.command({
        configureFailPoint: "failCommand",
        mode: { times: 1 },
        data: {
          failCommands: ["update"],
          blockConnection: true,
          blockTimeMS: 500,
        },
      });

      const running = run("--apply");
      await admin.command({
        waitForFailPoint: "failCommand",
        timesEntered: count + 1,
        maxTimeMS: 20_000,
      });
      await games.findOneAndUpdate({ _id: game._id }, update);
      const { code, output } = await running;

      assert.equal(code, 1);
      assert.match(output, /1 match\(es\) still miss a target score/);
      assert.deepEqual(await targetsOf(game), first);
      assert.equal((await run("--apply")).code, 0);
      assert.deepEqual(await targetsOf(game), second);
    });
});
