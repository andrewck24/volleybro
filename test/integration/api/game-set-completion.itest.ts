import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { useFakeAuth } from "../support/auth";
import { playSet, recordRally } from "../support/recording";
import { seedGame, type SeededGame } from "../support/seed";

describe("set and match completion", () => {
  let seeded: SeededGame;
  const repo = () => container.get<IGameRepository>(TYPES.GameRepository);

  beforeEach(async () => {
    useFakeAuth();
    seeded = await seedGame();
  });

  it("writes each set's win and decides the match once a side has a majority", async () => {
    await playSet(seeded, 0, [25, 20]);
    await playSet(seeded, 1, [20, 25]);
    await playSet(seeded, 2, [15, 10], 15);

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
    await playSet(seeded, 0, [24, 20]);
    expect((await repo().findById(seeded.gameId))!.sets[0]!.win).toBeNull();

    await recordRally(seeded, 0, [25, 20], 1);
    expect((await repo().findById(seeded.gameId))!.sets[0]!.win).toBe(true);
  });

  it("finishes a set at its own target with a two-point lead", async () => {
    await playSet(seeded, 0, [21, 19], 21);
    await playSet(seeded, 1, [21, 20], 21);
    await playSet(seeded, 2, [21, 19], 25);

    const game = await repo().findById(seeded.gameId);
    expect(game!.sets.map((set) => set.win)).toEqual([true, null, null]);
    expect(game!.sets.map((set) => set.targetScore)).toEqual([21, 21, 25]);
  });

  it("leaves the match undecided while sets are split without a majority", async () => {
    await playSet(seeded, 0, [25, 20]);
    await playSet(seeded, 1, [20, 25]);

    const game = await repo().findById(seeded.gameId);
    expect(game!.sets[0]!.win).toBe(true);
    expect(game!.sets[1]!.win).toBe(false);
    expect(game!.win).toBeNull();
  });
});
