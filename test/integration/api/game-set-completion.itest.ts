import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import { EntryType, MoveType } from "@/entities/game";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { PUT as recordEntries } from "@/app/api/games/[gameId]/sets/entries/route";
import { POST as createSet } from "@/app/api/games/[gameId]/sets/route";
import { useFakeAuth } from "../support/auth";
import { callRoute } from "../support/request";
import { seedGame, type SeededGame } from "../support/seed";

const options = { serve: "home", time: { start: "10:00", end: "" } };

const decidingRally = (
  homeScore: number,
  awayScore: number,
  homeWinsPoint: boolean,
  seq = 0,
) => ({
  type: EntryType.RALLY,
  id: `entry-${homeScore}-${awayScore}`,
  seq,
  at: "2026-03-01T10:00:00.000Z",
  win: homeWinsPoint,
  home: { score: homeScore, type: MoveType.ATTACK, num: 0 },
  away: { score: awayScore, type: MoveType.ATTACK, num: 0 },
});

describe("set and match completion", () => {
  let seeded: SeededGame;
  const repo = () => container.get<IGameRepository>(TYPES.GameRepository);

  beforeEach(async () => {
    useFakeAuth();
    seeded = await seedGame();
  });

  const playSet = async (
    setIndex: number,
    homeScore: number,
    awayScore: number,
    targetScore = 25,
  ) => {
    const created = await callRoute(createSet, {
      gameId: seeded.gameId,
      method: "POST",
      query: { si: setIndex },
      body: { lineup: seeded.lineup, options, targetScore },
    });
    expect(created.status).toBe(201);

    const res = await callRoute(recordEntries, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: setIndex },
      body: [decidingRally(homeScore, awayScore, homeScore > awayScore)],
    });
    expect(res.status).toBe(200);
  };

  it("writes each set's win and decides the match once a side has a majority", async () => {
    await playSet(0, 25, 20);
    await playSet(1, 20, 25);
    await playSet(2, 15, 10, 15);

    const game = await repo().findById(seeded.gameId);
    expect(game!.sets[0]!.win).toBe(true);
    expect(game!.sets[1]!.win).toBe(false);
    expect(game!.sets[2]!.win).toBe(true);
    expect(game!.win).toBe(true);

    const summaries = await repo().findGameSummaries(seeded.teamId);
    const summary = summaries.data.find((s) => s.id === seeded.gameId);
    expect(summary).toMatchObject({
      win: true,
      teams: {
        home: { sets: 2 },
        away: { sets: 1 },
      },
    });
  });

  it("leaves a set undecided until the rally that ends it", async () => {
    const created = await callRoute(createSet, {
      gameId: seeded.gameId,
      method: "POST",
      query: { si: 0 },
      body: { lineup: seeded.lineup, options, targetScore: 25 },
    });
    expect(created.status).toBe(201);

    await callRoute(recordEntries, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: 0 },
      body: [decidingRally(24, 20, true)],
    });
    expect((await repo().findById(seeded.gameId))!.sets[0]!.win).toBeNull();

    await callRoute(recordEntries, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: 0 },
      body: [decidingRally(25, 20, true, 1)],
    });
    expect((await repo().findById(seeded.gameId))!.sets[0]!.win).toBe(true);
  });

  it("finishes a set at its own target with a two-point lead", async () => {
    await playSet(0, 21, 19, 21);
    await playSet(1, 21, 20, 21);
    await playSet(2, 21, 19, 25);

    const game = await repo().findById(seeded.gameId);
    expect(game!.sets.map((set) => set.win)).toEqual([true, null, null]);
    expect(game!.sets.map((set) => set.targetScore)).toEqual([21, 21, 25]);
  });

  it("leaves the match undecided while sets are split without a majority", async () => {
    await playSet(0, 25, 20);
    await playSet(1, 20, 25);

    const game = await repo().findById(seeded.gameId);
    expect(game!.sets[0]!.win).toBe(true);
    expect(game!.sets[1]!.win).toBe(false);
    expect(game!.win).toBeNull();
  });
});
