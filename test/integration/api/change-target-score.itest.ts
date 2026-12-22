import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import { GameReason } from "@/entities/errors";
import { EntryType, MoveType } from "@/entities/game";
import { PUT as recordEntries } from "@/app/api/games/[gameId]/sets/entries/route";
import { POST as createSet } from "@/app/api/games/[gameId]/sets/route";
import { PUT as changeTarget } from "@/app/api/games/[gameId]/sets/target/route";
import { Game as GameModel } from "@/infrastructure/db/mongoose/schemas/game";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { silenceConsoleError } from "@test/support/http/route-request";
import mongoose from "mongoose";
import { useFakeAuth } from "../support/auth";
import { beforeNextGuardedWrite } from "../support/race";
import { callRoute } from "../support/request";
import { readRawGame, seedGame, type SeededGame } from "../support/seed";

describe("PUT /api/games/:id/sets/target", () => {
  let seeded: SeededGame;
  const stored = async () =>
    (await container
      .get<IGameRepository>(TYPES.GameRepository)
      .findById(seeded.gameId))!;

  beforeEach(async () => {
    useFakeAuth();
    seeded = await seedGame();
  });
  afterEach(() => jest.restoreAllMocks());

  const record = async (
    setIndex: number,
    home: number,
    away: number,
    seq = 0,
  ) => {
    const res = await callRoute(recordEntries, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: setIndex },
      body: [
        {
          type: EntryType.RALLY,
          id: `set-${setIndex}-rally-${seq}`,
          seq,
          at: "2026-03-01T10:00:00.000Z",
          win: home > away,
          home: { score: home, type: MoveType.ATTACK, num: 0 },
          away: { score: away, type: MoveType.ATTACK, num: 0 },
        },
      ],
    });
    expect(res.status).toBe(200);
    return res.json as { setCompletionConfirmed?: boolean };
  };
  const playSet = async (setIndex: number, home: number, away: number) => {
    const res = await callRoute(createSet, {
      gameId: seeded.gameId,
      method: "POST",
      query: { si: setIndex },
      body: {
        lineup: seeded.lineup,
        options: { serve: "home" },
        targetScore: 25,
      },
    });
    expect(res.status).toBe(201);
    await record(setIndex, home, away);
  };
  const change = (
    setIndex: number,
    expected: number | null,
    requested: number,
  ) =>
    callRoute(changeTarget, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: setIndex },
      body: { expected, requested },
    });

  it("finishes a set whose score already reaches the new target", async () => {
    await playSet(0, 23, 10);

    const res = await change(0, 25, 21);

    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ sets: [{ targetScore: 21, win: true }] });
    expect((await stored()).sets[0]).toMatchObject({
      targetScore: 21,
      win: true,
    });
  });

  it("keeps a set open until someone leads by two", async () => {
    await playSet(0, 20, 19);

    expect((await change(0, 25, 15)).status).toBe(200);

    expect((await stored()).sets[0]).toMatchObject({
      targetScore: 15,
      win: null,
    });
  });

  it("reopens a finished set and the match it decided, and keeps every entry", async () => {
    await playSet(0, 25, 20);
    await playSet(1, 25, 20);
    const before = await stored();
    expect(before.win).toBe(true);

    expect((await change(0, 25, 30)).status).toBe(200);

    const after = await stored();
    expect(after.win).toBeNull();
    expect(after.sets.map(({ win }) => win)).toEqual([null, true]);
    expect(after.sets.map(({ entries }) => entries)).toEqual(
      before.sets.map(({ entries }) => entries),
    );
  });

  it("confirms the result of a set that was reopened and finished again", async () => {
    await playSet(0, 25, 20);
    await change(0, 25, 26);

    const output = await record(0, 26, 20, 1);

    expect(output.setCompletionConfirmed).toBe(true);
    expect((await stored()).sets[0]!.win).toBe(true);
  });

  it("refuses a stale expected value, answers with the current one and writes nothing", async () => {
    const consoleSpy = silenceConsoleError();
    await playSet(0, 10, 5);
    await change(0, 25, 21);
    const before = await readRawGame(seeded.gameId);

    const res = await change(0, 25, 15);

    expect(res.status).toBe(409);
    expect(res.json).toEqual({
      code: "CONFLICT",
      reason: GameReason.TARGET_SCORE_CHANGED,
      current: 21,
    });
    expect(await readRawGame(seeded.gameId)).toEqual(before);
    consoleSpy.mockRestore();
  });

  it("succeeds without writing when a saved change is sent again", async () => {
    await playSet(0, 23, 10);
    await change(0, 25, 21);
    const before = await readRawGame(seeded.gameId);

    const res = await change(0, 25, 21);

    expect(res.status).toBe(200);
    expect(await readRawGame(seeded.gameId)).toEqual(before);
  });

  it("lets only one of two people who opened the same value save", async () => {
    const consoleSpy = silenceConsoleError();
    await playSet(0, 10, 5);

    const results = await Promise.all([change(0, 25, 21), change(0, 25, 15)]);

    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    const winner = results.find(({ status }) => status === 200)!;
    const [set] = (await stored()).sets;
    expect(winner.json).toMatchObject({
      sets: [{ targetScore: set!.targetScore }],
    });
    consoleSpy.mockRestore();
  });

  it("judges a rally that lands while the target is being changed", async () => {
    await playSet(0, 20, 10);
    beforeNextGuardedWrite(() => record(0, 21, 10, 1));

    expect((await change(0, 25, 21)).status).toBe(200);

    const [set] = (await stored()).sets;
    expect(set).toMatchObject({ targetScore: 21, win: true });
    expect(set!.entries).toHaveLength(2);
  });

  it("judges by the new target when it lands between a rally and its result", async () => {
    await playSet(0, 24, 20);
    beforeNextGuardedWrite(() => change(0, 25, 30));

    await record(0, 25, 20, 1);

    expect((await stored()).sets[0]).toMatchObject({
      targetScore: 30,
      win: null,
    });
  });

  it("sets the target of an older set that has none", async () => {
    await playSet(0, 21, 10);
    await GameModel.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(seeded.gameId) },
      { $unset: { "sets.0.targetScore": "" } },
    );

    expect((await change(0, null, 21)).status).toBe(200);

    expect((await stored()).sets[0]).toMatchObject({
      targetScore: 21,
      win: true,
    });
  });

  it("answers 404 for a set that does not exist", async () => {
    const consoleSpy = silenceConsoleError();
    await playSet(0, 10, 5);

    const res = await change(1, 25, 21);

    expect(res.status).toBe(404);
    expect(res.json).toMatchObject({ reason: GameReason.SET_NOT_FOUND });
    expect((await stored()).sets).toHaveLength(1);
    consoleSpy.mockRestore();
  });
});
