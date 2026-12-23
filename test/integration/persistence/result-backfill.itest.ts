import { backfillResults } from "@/infrastructure/db/backfill/results.mongo";
import { Game as GameModel } from "@/infrastructure/db/mongoose/schemas/game";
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

const by = (winner: string, endedBy = "score") => ({ winner, endedBy });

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
      result: by("home"),
      sets: [
        { ...before!.sets[0], result: by("home") },
        { ...before!.sets[1], result: by("home") },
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
      result: by("home"),
      sets: [{ result: by("home") }, { result: by("home") }],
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
      result: by("away"),
      sets: [{ result: by("away") }, { result: by("away") }],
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
      written ? by("home") : null,
    );
  });
});
