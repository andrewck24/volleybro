import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import { GameReason } from "@/entities/errors";
import { EntryType, MoveType, type RequestedScoring } from "@/entities/game";
import { PUT as changeScoring } from "@/app/api/games/[gameId]/scoring/route";
import { PUT as recordEntries } from "@/app/api/games/[gameId]/sets/entries/route";
import { POST as createSet } from "@/app/api/games/[gameId]/sets/route";
import { Game as GameModel } from "@/infrastructure/db/mongoose/schemas/game";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { silenceConsoleError } from "@test/support/http/route-request";
import mongoose from "mongoose";
import { useFakeAuth } from "../support/auth";
import { beforeNextGuardedWrite } from "../support/race";
import { callRoute } from "../support/request";
import { readRawGame, seedGame, type SeededGame } from "../support/seed";

const bestOf = (
  setCount: number,
  change: Partial<RequestedScoring> = {},
): RequestedScoring => ({
  setCount,
  targetScore: 25,
  decidingSetPoints: 15,
  ...change,
});

let seeded: SeededGame;

const stored = async () =>
  (await container
    .get<IGameRepository>(TYPES.GameRepository)
    .findById(seeded.gameId))!;

const addSet = (setIndex: number) =>
  callRoute(createSet, {
    gameId: seeded.gameId,
    method: "POST",
    query: { si: setIndex },
    body: {
      lineup: seeded.lineup,
      options: { serve: "home" },
      targetScore: 25,
    },
  });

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
};

const playSets = async (...scores: [number, number][]) => {
  for (const [setIndex, [home, away]] of scores.entries()) {
    expect((await addSet(setIndex)).status).toBe(201);
    await record(setIndex, home, away);
  }
};

const change = (expected: object, requested: object) =>
  callRoute(changeScoring, {
    gameId: seeded.gameId,
    method: "PUT",
    body: { expected, requested },
  });

let consoleSpy: ReturnType<typeof silenceConsoleError>;

beforeEach(async () => {
  consoleSpy = silenceConsoleError();
  useFakeAuth();
  seeded = await seedGame();
});
afterEach(() => {
  consoleSpy.mockRestore();
  jest.restoreAllMocks();
});

describe("PUT /api/games/:id/scoring", () => {
  it("decides and reopens the match as the set count changes", async () => {
    await change(bestOf(3), bestOf(5));
    await playSets([25, 20], [20, 25], [25, 20]);
    expect((await stored()).win).toBeNull();

    const res = await change(bestOf(5), bestOf(3));
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({
      win: true,
      info: { scoring: bestOf(3) },
    });
    expect((await stored()).win).toBe(true);

    expect((await change(bestOf(3), bestOf(5))).status).toBe(200);
    expect((await stored()).win).toBeNull();
  });

  it("leaves the targets, results and entries of existing sets as they are", async () => {
    await playSets([25, 20], [10, 5]);
    const before = (await stored()).sets;

    const res = await change(
      bestOf(3),
      bestOf(3, { targetScore: 21, decidingSetPoints: 11 }),
    );

    expect(res.status).toBe(200);
    const { info, sets } = await stored();
    expect(info.scoring).toEqual(
      bestOf(3, { targetScore: 21, decidingSetPoints: 11 }),
    );
    expect(sets).toEqual(before);
  });

  it("raises the version of every set, so a write planned before it is planned again", async () => {
    await playSets([25, 20], [10, 5]);
    const versions = async () =>
      (await readRawGame(seeded.gameId))!.sets.map(
        ({ ver }: { ver: number }) => ver,
      );
    const before = await versions();

    await change(bestOf(3), bestOf(5));

    expect(await versions()).toEqual(before.map((ver: number) => ver + 1));
  });

  it("changes the format of a match without sets", async () => {
    expect((await change(bestOf(3), bestOf(1))).status).toBe(200);

    const { info, win } = await stored();
    expect(info.scoring.setCount).toBe(1);
    expect(win).toBeNull();
  });

  it("refuses a format below the number of started sets", async () => {
    await playSets([25, 20], [3, 1]);
    const before = await readRawGame(seeded.gameId);

    const res = await change(bestOf(3), bestOf(1));

    expect(res.status).toBe(400);
    expect(res.json).toMatchObject({
      reason: GameReason.SET_COUNT_BELOW_STARTED,
    });
    expect(await readRawGame(seeded.gameId)).toEqual(before);
  });

  it("counts a set that starts while the format is being changed", async () => {
    await playSets([25, 20]);
    beforeNextGuardedWrite(() => addSet(1));

    const res = await change(bestOf(3), bestOf(1));

    expect(res.status).toBe(400);
    const { info, sets } = await stored();
    expect(info.scoring.setCount).toBe(3);
    expect(sets).toHaveLength(2);
  });

  it("decides by the new set count when it lands between a rally and its result", async () => {
    await playSets([24, 20]);
    beforeNextGuardedWrite(() => change(bestOf(3), bestOf(1)));

    await record(0, 25, 20, 1);

    const { win, sets } = await stored();
    expect(sets[0]!.win).toBe(true);
    expect(win).toBe(true);
  });

  it.each([
    ["set count", { setCount: 5 }],
    ["default target", { targetScore: 21 }],
    ["deciding points", { decidingSetPoints: 11 }],
  ])(
    "refuses a stale expected %s, answers with the current format and writes nothing",
    async (_label, difference) => {
      const before = await readRawGame(seeded.gameId);

      const res = await change({ ...bestOf(3), ...difference }, bestOf(1));

      expect(res.status).toBe(409);
      expect(res.json).toEqual({
        code: "CONFLICT",
        reason: GameReason.SCORING_CHANGED,
        current: bestOf(3),
      });
      expect(await readRawGame(seeded.gameId)).toEqual(before);
    },
  );

  it("succeeds without writing when a saved change is sent again", async () => {
    await playSets([25, 20]);
    await change(bestOf(3), bestOf(1));
    const before = await readRawGame(seeded.gameId);

    const res = await change(bestOf(3), bestOf(1));

    expect(res.status).toBe(200);
    expect(await readRawGame(seeded.gameId)).toEqual(before);
  });

  it("changes an older match that stores no default target", async () => {
    await GameModel.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(seeded.gameId) },
      { $unset: { "info.scoring.targetScore": "" } },
    );

    const res = await change({ ...bestOf(3), targetScore: null }, bestOf(5));

    expect(res.status).toBe(200);
    expect((await stored()).info.scoring).toEqual(bestOf(5));
  });
});

describe("adding a set to a match that has no room for it", () => {
  it("refuses a set in a decided match until a change reopens it", async () => {
    await playSets([25, 20], [25, 20]);

    const refused = await addSet(2);
    expect(refused.status).toBe(400);
    expect(refused.json).toMatchObject({ reason: GameReason.MATCH_DECIDED });
    expect((await stored()).sets).toHaveLength(2);

    await change(bestOf(3), bestOf(5));
    expect((await addSet(2)).status).toBe(201);
  });

  it("refuses a set beyond the set count of an undecided match", async () => {
    await change(bestOf(3), bestOf(1));
    await playSets([10, 5]);

    const res = await addSet(1);

    expect(res.status).toBe(400);
    expect(res.json).toMatchObject({ reason: GameReason.SET_COUNT_REACHED });
    expect((await stored()).sets).toHaveLength(1);
  });

  it("refuses a set when the format changes before the set is written", async () => {
    await playSets([25, 20]);
    const updateOne = GameModel.updateOne.bind(GameModel);
    jest
      .spyOn(GameModel, "updateOne")
      .mockImplementationOnce(
        (...args) =>
          change(bestOf(3), bestOf(1)).then(() =>
            updateOne(...args),
          ) as unknown as ReturnType<typeof GameModel.updateOne>,
      );

    const res = await addSet(1);

    expect(res.status).toBe(400);
    expect(res.json).toMatchObject({ reason: GameReason.MATCH_DECIDED });
    expect((await stored()).sets).toHaveLength(1);
  });
});
