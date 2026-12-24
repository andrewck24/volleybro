import { deriveGameResults } from "@/entities/game";
import { backfillResults } from "@/infrastructure/db/backfill/results.mongo";
import { Game as GameModel } from "@/infrastructure/db/mongoose/schemas/game";
import { byScore } from "@test/support/fixtures/results";
import type { mongo } from "mongoose";

const rally = (home: number, away: number) => ({
  type: "Rally",
  win: home > away,
  home: { score: home },
  away: { score: away },
});

const oldSet = (home: number, away: number, win: boolean | null) => ({
  win,
  targetScore: 25,
  entries: [rally(home, away)],
});

const games = () => GameModel.collection;

const oldGame = async (win: boolean | null, sets: object[]) =>
  (
    await games().insertOne({
      win,
      info: { scoring: { setCount: 3 } },
      sets,
    })
  ).insertedId;

const stored = (_id: mongo.ObjectId) => games().findOne({ _id });

const by = (winner: string, endedBy: string) => ({ winner, endedBy });

const run = (write = true) => backfillResults(games(), { isWrite: write });

describe("the result backfill", () => {
  it("writes nothing on a dry run and reports what it would write", async () => {
    const id = await oldGame(true, [oldSet(25, 20, true)]);
    const before = await stored(id);

    expect(await run(false)).toMatchObject({ outdated: 1, written: 0 });

    expect(await stored(id)).toEqual(before);
  });

  it("only adds results, and keeps what every match shows", async () => {
    const id = await oldGame(true, [
      oldSet(25, 20, true),
      oldSet(25, 18, true),
      { win: null, targetScore: 25, entries: [] },
    ]);
    const before = await stored(id);

    expect(await run()).toMatchObject({ written: 1, changes: [] });

    expect(await stored(id)).toEqual({
      ...before,
      result: byScore(true),
      sets: [
        { ...before!.sets[0], result: byScore(true) },
        { ...before!.sets[1], result: byScore(true) },
        { ...before!.sets[2], result: null },
      ],
    });
  });

  it("shows a decided match with a later set in progress as in progress, and says so", async () => {
    const id = await oldGame(true, [
      oldSet(25, 20, true),
      oldSet(25, 18, true),
      oldSet(3, 2, null),
    ]);

    const report = await run();

    expect(report.changes).toEqual([
      {
        gameId: String(id),
        before: "home",
        after: null,
        isExpected: true,
      },
    ]);
    expect((await stored(id))!.result).toBeNull();
  });

  it("judges again the rallies the old version recorded between two runs", async () => {
    const id = await oldGame(null, [oldSet(25, 20, true), oldSet(3, 2, null)]);
    await run();
    await games().updateOne({ _id: id }, {
      $set: { win: true, "sets.1.win": true },
      $push: { "sets.1.entries": rally(25, 9) },
      $inc: { "sets.1.ver": 1 },
    } as object);

    expect(await run()).toMatchObject({ written: 1 });

    expect(await stored(id)).toMatchObject({
      result: byScore(true),
      sets: [{ result: byScore(true) }, { result: byScore(true) }],
    });
    expect(await run()).toMatchObject({ outdated: 0, written: 0 });
  });

  it("leaves results chosen by hand alone", async () => {
    const id = await oldGame(null, [
      { ...oldSet(12, 8, null), result: by("away", "set") },
    ]);
    await games().updateOne(
      { _id: id },
      { $set: { result: by("draw", "manual") } },
    );
    const before = await stored(id);

    expect(await run()).toMatchObject({ outdated: 0, written: 0 });

    expect(await stored(id)).toEqual(before);
  });

  it("keeps the stored result of a set without a target score", async () => {
    const id = await oldGame(false, [
      { win: false, entries: [rally(25, 20)] },
      oldSet(10, 25, false),
    ]);

    await run();

    expect(await stored(id)).toMatchObject({
      result: byScore(false),
      sets: [{ result: byScore(false) }, { result: byScore(false) }],
    });
  });

  it.each([
    ["judges a game again when another write lands first", 1, 1, []],
    ["lists a game it keeps losing and writes nothing to it", 5, 0, ["id"]],
  ])("%s", async (_label, losses, written, contended) => {
    const id = await oldGame(true, [oldSet(25, 20, true)]);
    let remaining = losses;
    const collection = games();
    const racing = {
      find: collection.find.bind(collection),
      findOne: collection.findOne.bind(collection),
      updateOne: async (filter: object, update: object) => {
        if (remaining-- > 0)
          await collection.updateOne(
            { _id: id },
            { $inc: { "sets.0.ver": 1 } },
          );
        return collection.updateOne(filter, update);
      },
    } as unknown as mongo.Collection;

    const report = await backfillResults(racing, { isWrite: true });

    expect(report.written).toBe(written);
    expect(report.contended).toEqual(contended.map(() => String(id)));
    expect((await stored(id))!.sets[0].result ?? null).toEqual(
      written ? byScore(true) : null,
    );
  });

  it("judges the last score as the app does, past a stored rally without a winner", async () => {
    const { win: _win, ...unreadable } = rally(25, 20);
    const id = await oldGame(null, [
      {
        win: null,
        targetScore: 25,
        entries: [rally(24, 20), unreadable],
      },
    ]);
    const app = deriveGameResults(
      (await stored(id)) as unknown as Parameters<typeof deriveGameResults>[0],
    );

    await run();

    expect((await stored(id))!.sets[0].result).toEqual(app.sets[0]);
    expect(app.sets[0]).toBeNull();
  });

  it("does not store a stale result over a rally recorded while it ran", async () => {
    const id = await oldGame(null, [oldSet(24, 20, null)]);
    let isRecorded = false;
    const recording = {
      find: games().find.bind(games()),
      updateOne: games().updateOne.bind(games()),
      findOne: async (filter: mongo.Filter<mongo.Document>) => {
        const game = await games().findOne(filter);
        if (!isRecorded) {
          isRecorded = true;
          await games().updateOne({ _id: id }, {
            $push: { "sets.0.entries": rally(25, 20) },
            $inc: { "sets.0.ver": 1 },
          } as object);
        }
        return game;
      },
    } as unknown as mongo.Collection;

    await backfillResults(recording, { isWrite: true });

    expect((await stored(id))!.sets[0].result).toEqual(byScore(true));
  });

  it("leaves each match whole when it stops halfway, and completes on the next run", async () => {
    const first = await oldGame(null, [oldSet(25, 20, true)]);
    const second = await oldGame(null, [oldSet(20, 25, false)]);
    const untouched = await stored(second);
    let writes = 0;
    const stopping = {
      find: games().find.bind(games()),
      findOne: games().findOne.bind(games()),
      updateOne: async (...args: Parameters<mongo.Collection["updateOne"]>) => {
        if (++writes > 1) throw new Error("stopped");
        return games().updateOne(...args);
      },
    } as unknown as mongo.Collection;

    await expect(backfillResults(stopping, { isWrite: true })).rejects.toThrow(
      "stopped",
    );

    expect(await stored(first)).toMatchObject({
      result: null,
      sets: [{ result: byScore(true) }],
    });
    expect(await stored(second)).toEqual(untouched);

    expect(await run()).toMatchObject({ written: 1 });
    expect(await run()).toMatchObject({ outdated: 0 });
  });

  const finish = { "sets.1.entries": [rally(25, 9)] };
  const open = [oldSet(25, 20, true), oldSet(3, 2, null)];
  const decided = [oldSet(25, 20, true), oldSet(25, 9, true)];

  it.each([
    ["finished", null, open, { win: true, ...finish }, byScore(true), true],
    [
      "reopened by a longer format",
      true,
      decided,
      { win: null, "info.scoring.setCount": 5 },
      null,
      true,
    ],
    [
      "left disagreeing with its rallies",
      null,
      open,
      { win: false, ...finish },
      byScore(true),
      false,
    ],
  ])(
    "reports a match the old version %s between two runs",
    async (_label, win, sets, change, expected, isExpected) => {
      const id = await oldGame(win, sets);
      await run();
      await games().updateOne({ _id: id }, {
        $set: change,
        $inc: { "sets.1.ver": 1 },
      } as object);

      const report = await run();

      expect((await stored(id))!.result).toEqual(expected);
      expect(report.changes).toMatchObject([{ isExpected }]);
    },
  );
});
