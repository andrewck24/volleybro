import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import { GameReason, NotFoundError, ValidationError } from "@/entities/errors";
import { MoveType, Side, type Game, type Set } from "@/entities/game";
import {
  createRecordedRally,
  createRecordedSubstitution,
} from "@test/support/fixtures/entries";
import { barrier, releaseGates } from "@test/support/gates";
import { Game as GameModel } from "@/infrastructure/db/mongoose/schemas/game";
import mongoose from "mongoose";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { Position, type Lineup } from "@/entities/team";
import { beforeNextGuardedWrite } from "../support/race";
import { lineupFor, oid, readRawGame, seedGame } from "../support/seed";

const startedSet = (lineup: Lineup) => {
  const lineups = { home: lineup, away: { ...lineup, starting: [] } };
  return {
    result: null,
    targetScore: 25,
    startingLineups: lineups,
    lineups,
    options: { serve: Side.HOME, time: { start: "10:00", end: "" } },
    entries: [],
  } as unknown as Set;
};

const games = () => container.get<IGameRepository>(TYPES.GameRepository);

const at = new Date("2026-03-01T10:00:00.000Z");
const rallyAt = (home: number, away: number) =>
  createRecordedRally({
    id: "last",
    seq: 0,
    win: home > away,
    home: { score: home, type: MoveType.ATTACK, num: 0 },
    away: { score: away, type: MoveType.ATTACK, num: 0 },
  });
const editAt = new Date("2026-03-01T10:01:00.000Z");
const record = (
  gameId: string,
  setIndex: number,
  home = 25,
  away = 20,
  time = at,
) =>
  games().upsertEntries(
    { gameId, setIndex },
    [{ entry: rallyAt(home, away), at: time }],
    oid(),
  );
const seedPlayedSet = async (home?: number, away?: number) => {
  const { gameId, playerIds } = await seedGame();
  const set = startedSet(lineupFor(playerIds));
  await games().addSet({ gameId, setIndex: 0 }, set);
  await record(gameId, 0, home, away);
  return { gameId, set };
};
const bestOfThree = {
  setCount: 3,
  targetScore: 25,
  decidingSetPoints: 15,
};
const single = { ...bestOfThree, setCount: 1 };
const updateRaw = (gameId: string, update: Record<string, unknown>) =>
  GameModel.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(gameId) },
    update,
  );

afterEach(() => {
  releaseGates();
  jest.restoreAllMocks();
});

describe("game reads and writes", () => {
  it("finds no game for an id nobody holds", async () => {
    expect(await games().findById(oid())).toBeNull();
  });

  it("reads an id that is not an ObjectId as a game that does not exist", async () => {
    await expect(games().findById("not-an-id")).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("reads every player id the stored sets hold back as a string", async () => {
    const { gameId, playerIds } = await seedGame({ playerCount: 8 });
    const [scorer, , outgoing] = playerIds as [string, string, string];
    const incoming = playerIds[6]!;
    const set = startedSet({
      ...lineupFor(playerIds),
      substitutes: [{ id: incoming, position: Position.OH }],
    });

    const added = await games().addSet({ gameId, setIndex: 0 }, set);
    const written = await games().upsertEntries(
      { gameId, setIndex: 0 },
      [
        createRecordedRally({
          id: "rally-1",
          seq: 0,
          home: {
            score: 1,
            type: MoveType.ATTACK,
            num: 1,
            player: { id: scorer, zone: 4 },
          },
          away: { score: 0, type: MoveType.ATTACK, num: 1 },
        }),
        createRecordedSubstitution({
          id: "sub-1",
          seq: 1,
          team: Side.HOME,
          players: { in: incoming, out: outgoing },
        }),
      ].map((entry) => ({ entry, at })),
      oid(),
    );
    const stored = (await games().findById(gameId))!;

    expect(added.sets[0]!.lineups.home.starting.map((s) => s.id)).toEqual(
      playerIds.slice(0, 6),
    );
    for (const entries of [written.sets[0]!.entries, stored.sets[0]!.entries]) {
      const [rally, substitution] = entries as unknown as [
        { home: { player: { id: string; zone: number } } },
        { players: { in: string; out: string } },
      ];
      expect(rally.home.player).toEqual({ id: scorer, zone: 4 });
      expect(substitution.players).toEqual({ in: incoming, out: outgoing });
    }
  });

  it("rejects completion of a missing set without padding the stored sets array", async () => {
    const { gameId, playerIds } = await seedGame();
    await games().addSet(
      { gameId, setIndex: 0 },
      startedSet(lineupFor(playerIds)),
    );
    const id = new mongoose.Types.ObjectId(gameId);
    const before = await GameModel.collection.findOne({ _id: id });

    await expect(
      games().completeSet({ gameId, setIndex: 1 }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      reason: GameReason.SET_NOT_FOUND,
    });

    const after = await GameModel.collection.findOne({ _id: id });
    expect(after?.sets).toEqual(before?.sets);
    expect(after?.sets).toHaveLength(1);
    expect(after?.sets).not.toContain(null);
  });

  describe("saving results", () => {
    it("judges the rallies stored when the result is written, not those it first read", async () => {
      const { gameId } = await seedPlayedSet();
      await updateRaw(gameId, {
        $set: { "sets.0.result": { winner: "away", endedBy: "score" } },
      });
      beforeNextGuardedWrite(() => record(gameId, 0, 24, 20, editAt));

      await games().completeSet({ gameId, setIndex: 0 });

      expect((await games().findById(gameId))!.sets[0]!.result).toBeNull();
    });

    it("judges the match by the set count stored when the result is written", async () => {
      const { gameId } = await seedPlayedSet();
      beforeNextGuardedWrite(() =>
        updateRaw(gameId, { $set: { "info.scoring.setCount": 1 } }),
      );

      await games().completeSet({ gameId, setIndex: 0 });

      expect((await games().findById(gameId))!.result?.winner).toBe("home");
    });

    it("keeps a match result that a set added in the meantime decided", async () => {
      const { gameId, set } = await seedPlayedSet();
      beforeNextGuardedWrite(async () => {
        await games().addSet({ gameId, setIndex: 1 }, set);
        await record(gameId, 1);
        await games().completeSet({ gameId, setIndex: 1 });
      });

      await games().completeSet({ gameId, setIndex: 0 });

      expect((await games().findById(gameId))!.result?.winner).toBe("home");
    });

    it("saves the result of every set whose stored result is out of date", async () => {
      const { gameId, set } = await seedPlayedSet();
      await games().addSet({ gameId, setIndex: 1 }, set);
      await record(gameId, 1);

      await games().completeSet({ gameId, setIndex: 1 });

      const game = (await games().findById(gameId))!;
      expect(game.sets.map(({ result }) => result?.winner)).toEqual([
        "home",
        "home",
      ]);
      expect(game.result?.winner).toBe("home");
    });

    it("keeps the stored results when the written set has no target score", async () => {
      const { gameId } = await seedPlayedSet();
      await updateRaw(gameId, {
        $set: {
          "sets.0.result": { winner: "home", endedBy: "score" },
          result: { winner: "home", endedBy: "score" },
        },
        $unset: { "sets.0.targetScore": "" },
      });
      await record(gameId, 0, 10, 5, editAt);

      await games().completeSet({ gameId, setIndex: 0 });

      const game = (await games().findById(gameId))!;
      expect(game.sets[0]!.result?.winner).toBe("home");
      expect(game.result?.winner).toBe("home");
    });
  });

  describe("changing a target score or the match format", () => {
    const changeTarget = (
      gameId: string,
      expected: number | null,
      requested: number,
    ) =>
      games().changeTargetScore(
        { gameId, setIndex: 0 },
        { expected, requested },
      );

    it.each([
      [
        "a stale target score",
        (gameId: string) => changeTarget(gameId, 15, 21),
        { reason: GameReason.TARGET_SCORE_CHANGED, current: 25 },
      ],
      [
        "a stale match format",
        (gameId: string) =>
          games().changeScoring(gameId, {
            expected: single,
            requested: { ...bestOfThree, setCount: 5 },
          }),
        { reason: GameReason.SCORING_CHANGED, current: bestOfThree },
      ],
    ])("writes nothing for %s", async (_label, send, refusal) => {
      const { gameId } = await seedPlayedSet(10, 5);
      const before = await readRawGame(gameId);

      await expect(send(gameId)).rejects.toMatchObject(refusal);

      expect(await readRawGame(gameId)).toEqual(before);
    });

    it.each([
      ["target score", (gameId: string) => changeTarget(gameId, 15, 25)],
      [
        "match format",
        (gameId: string) =>
          games().changeScoring(gameId, {
            expected: single,
            requested: bestOfThree,
          }),
      ],
    ])(
      "accepts a saved %s that is sent again and writes nothing",
      async (_label, send) => {
        const { gameId } = await seedPlayedSet(10, 5);
        const before = await readRawGame(gameId);

        expect((await send(gameId)).id).toBe(gameId);

        expect(await readRawGame(gameId)).toEqual(before);
      },
    );

    it("raises the version of every set with the match format", async () => {
      const { gameId, set } = await seedPlayedSet(25, 20);
      await games().addSet({ gameId, setIndex: 1 }, set);
      const versions = async () =>
        (await readRawGame(gameId))!.sets.map(
          ({ ver }: { ver?: number }) => ver ?? 0,
        );
      const before = await versions();

      await games().changeScoring(gameId, {
        expected: bestOfThree,
        requested: { ...bestOfThree, setCount: 5 },
      });

      expect(await versions()).toEqual(before.map((ver: number) => ver + 1));
    });

    it("judges a rally that lands while the target is being changed", async () => {
      const { gameId } = await seedPlayedSet(20, 10);
      beforeNextGuardedWrite(() => record(gameId, 0, 21, 10, editAt));

      await changeTarget(gameId, 25, 21);

      const [stored] = (await games().findById(gameId))!.sets;
      expect(stored).toMatchObject({
        targetScore: 21,
        result: { winner: "home" },
        entries: [{ home: { score: 21 } }],
      });
    });

    it("judges by the new target when it lands between a rally and its result", async () => {
      const { gameId } = await seedPlayedSet(25, 20);
      beforeNextGuardedWrite(() => changeTarget(gameId, 25, 30));

      await games().completeSet({ gameId, setIndex: 0 });

      expect((await games().findById(gameId))!.sets[0]).toMatchObject({
        targetScore: 30,
        result: null,
      });
    });

    it("counts a set that starts while the format is being changed", async () => {
      const { gameId, set } = await seedPlayedSet(25, 20);
      beforeNextGuardedWrite(() =>
        games().addSet({ gameId, setIndex: 1 }, set),
      );

      await expect(
        games().changeScoring(gameId, {
          expected: bestOfThree,
          requested: single,
        }),
      ).rejects.toMatchObject({ reason: GameReason.SET_COUNT_BELOW_STARTED });

      const { info, sets } = (await games().findById(gameId))!;
      expect(info.scoring.setCount).toBe(3);
      expect(sets).toHaveLength(2);
    });

    it("sets the target of an older set that has none", async () => {
      const { gameId } = await seedPlayedSet(21, 10);
      await updateRaw(gameId, { $unset: { "sets.0.targetScore": "" } });

      await changeTarget(gameId, null, 21);

      expect((await games().findById(gameId))!.sets[0]).toMatchObject({
        targetScore: 21,
        result: { winner: "home" },
      });
    });

    it("changes an older match that stores no default target", async () => {
      const { gameId } = await seedGame();
      await updateRaw(gameId, { $unset: { "info.scoring.targetScore": "" } });

      const changed = await games().changeScoring(gameId, {
        expected: { ...bestOfThree, targetScore: null },
        requested: single,
      });

      expect(changed.info.scoring).toEqual(single);
    });
  });

  it("leaves the fields a set write does not touch as they were", async () => {
    const { gameId, teamId, playerIds } = await seedGame();
    const set = startedSet(lineupFor(playerIds));

    const written: Game = await games().addSet({ gameId, setIndex: 0 }, set);

    expect(written).toMatchObject({ id: gameId, teamId, result: null });
    expect(written.teams.home.name).toBe("Home");
  });

  it("stores game snapshot and set lineups without ids", async () => {
    const lineup = lineupFor(Array.from({ length: 6 }, oid));
    const game = await games().create({
      result: null,
      teamId: oid(),
      info: {
        scoring: { setCount: 3, targetScore: 25, decidingSetPoints: 15 },
      },
      teams: {
        home: {
          id: oid(),
          name: "Home",
          players: [],
          staffs: [],
          lineup,
        },
        away: { id: oid(), name: "Away", players: [], staffs: [] },
      },
      sets: [],
    });
    await games().addSet({ gameId: game.id, setIndex: 0 }, startedSet(lineup));

    const stored = await GameModel.collection.findOne({
      _id: new mongoose.Types.ObjectId(game.id),
    });
    const storedSet = stored?.sets?.[0];
    expect(stored?.teams?.home?.lineup).not.toHaveProperty("_id");
    expect(storedSet?.startingLineups?.home).not.toHaveProperty("_id");
    expect(storedSet?.startingLineups?.away).not.toHaveProperty("_id");
    expect(storedSet?.lineups?.home).not.toHaveProperty("_id");
    expect(storedSet?.lineups?.away).not.toHaveProperty("_id");
  });

  describe("adding a set", () => {
    it("appends a set without overwriting concurrent entries", async () => {
      const { gameId, playerIds } = await seedGame();
      await games().addSet(
        { gameId, setIndex: 0 },
        startedSet(lineupFor(playerIds)),
      );

      const writeBarrier = barrier(2);
      const updateOne = GameModel.updateOne.bind(GameModel);
      const bulkWrite = GameModel.bulkWrite.bind(GameModel);
      const updateOneSpy = jest
        .spyOn(GameModel, "updateOne")
        .mockImplementation(
          (...args) =>
            writeBarrier
              .wait()
              .then(() => updateOne(...args)) as unknown as ReturnType<
              typeof GameModel.updateOne
            >,
        );
      const bulkWriteSpy = jest
        .spyOn(GameModel, "bulkWrite")
        .mockImplementation(
          (...args) =>
            writeBarrier
              .wait()
              .then(() => bulkWrite(...args)) as unknown as ReturnType<
              typeof GameModel.bulkWrite
            >,
        );
      const writes = [
        games().addSet(
          { gameId, setIndex: 1 },
          startedSet(lineupFor(playerIds)),
        ),
        games().upsertEntries(
          { gameId, setIndex: 0 },
          [{ entry: createRecordedRally({ id: "rally-1", seq: 0 }), at }],
          oid(),
        ),
      ];
      try {
        const settledBeforeBothWrites = Promise.race(
          writes.map((write) =>
            write.then(() =>
              Promise.reject(
                new Error("A write finished before the barrier opened"),
              ),
            ),
          ),
        );
        await Promise.race([writeBarrier.ready, settledBeforeBothWrites]);
      } finally {
        writeBarrier.release();
        await Promise.allSettled(writes);
        updateOneSpy.mockRestore();
        bulkWriteSpy.mockRestore();
      }
      await Promise.all(writes);

      const stored = await games().findById(gameId);
      expect(stored?.sets).toHaveLength(2);
      expect(stored?.sets[0]?.entries.map((entry) => entry.id)).toEqual([
        "rally-1",
      ]);
      expect(stored?.sets[1]?.entries).toEqual([]);
    });

    it.each([
      ["a game that does not exist", NotFoundError, "missing", 0],
      ["a gap before the last set", ValidationError, "empty", 1],
      ["an index a set already holds", ValidationError, "started", 0],
    ])("refuses %s and writes nothing", async (_name, error, kind, index) => {
      const { gameId, playerIds } = await seedGame();
      const set = startedSet(lineupFor(playerIds));
      if (kind === "started")
        await games().addSet({ gameId, setIndex: 0 }, set);
      const target = kind === "missing" ? oid() : gameId;
      const before = await readRawGame(gameId);

      await expect(
        games().addSet({ gameId: target, setIndex: index }, set),
      ).rejects.toBeInstanceOf(error);
      if (kind === "missing")
        await expect(
          games().addSet({ gameId: target, setIndex: index }, set),
        ).rejects.toMatchObject({ reason: GameReason.GAME_NOT_FOUND });

      expect(await readRawGame(gameId)).toEqual(before);
    });

    it("asks again when a new format leaves no room for the added set first", async () => {
      const { gameId, set } = await seedPlayedSet(10, 5);
      beforeNextGuardedWrite(
        () =>
          games().changeScoring(gameId, {
            expected: bestOfThree,
            requested: single,
          }),
        "updateOne",
      );

      await expect(
        games().addSet({ gameId, setIndex: 1 }, set),
      ).rejects.toMatchObject({ reason: GameReason.RESULT_CHANGED });

      expect((await games().findById(gameId))!.sets).toHaveLength(1);
    });

    it("asks again when a rally decides the match first", async () => {
      const { gameId, set } = await seedPlayedSet(25, 20);
      await games().addSet({ gameId, setIndex: 1 }, set);
      await record(gameId, 1, 24, 20);
      beforeNextGuardedWrite(
        () => record(gameId, 1, 25, 20, editAt),
        "updateOne",
      );

      await expect(
        games().addSet({ gameId, setIndex: 2 }, set),
      ).rejects.toMatchObject({ reason: GameReason.RESULT_CHANGED });

      expect((await games().findById(gameId))!.sets).toHaveLength(2);
    });

    it("drops the home team's lineup when asked to", async () => {
      const { gameId, playerIds } = await seedGame();
      const id = new mongoose.Types.ObjectId(gameId);
      await mongoose.connection
        .collection("games")
        .updateOne({ _id: id }, { $set: { "teams.home.lineup": {} } });

      await games().addSet(
        { gameId, setIndex: 0 },
        startedSet(lineupFor(playerIds)),
        { clearTeamLineup: true },
      );

      expect((await readRawGame(gameId))!.teams.home).not.toHaveProperty(
        "lineup",
      );
    });
  });
});
