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
    win: null,
    targetScore: 25,
    startingLineups: lineups,
    lineups,
    options: { serve: Side.HOME, time: { start: "10:00", end: "" } },
    entries: [],
  } as unknown as Set;
};

const games = () => container.get<IGameRepository>(TYPES.GameRepository);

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
    const at = new Date("2026-03-01T10:00:00.000Z");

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
    const at = new Date("2026-03-01T10:00:00.000Z");
    const rallyAt = (home: number, away: number) =>
      createRecordedRally({
        id: "last",
        seq: 0,
        win: home > away,
        home: { score: home, type: MoveType.ATTACK, num: 0 },
        away: { score: away, type: MoveType.ATTACK, num: 0 },
      });
    const record = (gameId: string, setIndex: number, home = 25, away = 20) =>
      games().upsertEntries(
        { gameId, setIndex },
        [{ entry: rallyAt(home, away), at }],
        oid(),
      );
    const seedFinishedSet = async () => {
      const { gameId, playerIds } = await seedGame();
      const set = startedSet(lineupFor(playerIds));
      await games().addSet({ gameId, setIndex: 0 }, set);
      await record(gameId, 0);
      return { gameId, set };
    };
    const change = (gameId: string, update: Record<string, unknown>) =>
      GameModel.collection.updateOne(
        { _id: new mongoose.Types.ObjectId(gameId) },
        update,
      );

    it("judges the rallies stored when the result is written, not those it first read", async () => {
      const { gameId } = await seedFinishedSet();
      await change(gameId, { $set: { "sets.0.win": false } });
      beforeNextGuardedWrite(() => record(gameId, 0, 24, 20));

      await games().completeSet({ gameId, setIndex: 0 });

      expect((await games().findById(gameId))!.sets[0]!.win).toBeNull();
    });

    it("judges the match by the set count stored when the result is written", async () => {
      const { gameId } = await seedFinishedSet();
      beforeNextGuardedWrite(() =>
        change(gameId, { $set: { "info.scoring.setCount": 1 } }),
      );

      await games().completeSet({ gameId, setIndex: 0 });

      expect((await games().findById(gameId))!.win).toBe(true);
    });

    it("keeps a match result that a set added in the meantime decided", async () => {
      const { gameId, set } = await seedFinishedSet();
      beforeNextGuardedWrite(async () => {
        await games().addSet({ gameId, setIndex: 1 }, set);
        await record(gameId, 1);
        await games().completeSet({ gameId, setIndex: 1 });
      });

      await games().completeSet({ gameId, setIndex: 0 });

      expect((await games().findById(gameId))!.win).toBe(true);
    });

    it("saves the result of every set whose stored result is out of date", async () => {
      const { gameId, set } = await seedFinishedSet();
      await games().addSet({ gameId, setIndex: 1 }, set);
      await record(gameId, 1);

      await games().completeSet({ gameId, setIndex: 1 });

      const game = (await games().findById(gameId))!;
      expect(game.sets.map(({ win }) => win)).toEqual([true, true]);
      expect(game.win).toBe(true);
    });

    it("keeps the stored results when the written set has no target score", async () => {
      const { gameId } = await seedFinishedSet();
      await change(gameId, {
        $set: { "sets.0.win": true, win: true },
        $unset: { "sets.0.targetScore": "" },
      });
      await record(gameId, 0, 10, 5);

      await games().completeSet({ gameId, setIndex: 0 });

      const game = (await games().findById(gameId))!;
      expect(game.sets[0]!.win).toBe(true);
      expect(game.win).toBe(true);
    });
  });

  it("leaves the fields a set write does not touch as they were", async () => {
    const { gameId, teamId, playerIds } = await seedGame();
    const set = startedSet(lineupFor(playerIds));

    const written: Game = await games().addSet({ gameId, setIndex: 0 }, set);

    expect(written).toMatchObject({ id: gameId, teamId, win: false });
    expect(written.teams.home.name).toBe("Home");
  });

  it("stores game snapshot and set lineups without ids", async () => {
    const lineup = lineupFor(Array.from({ length: 6 }, oid));
    const game = await games().create({
      win: false,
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
      const at = new Date("2026-03-01T10:00:00.000Z");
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
