import { ralliesTo } from "@test/support/fixtures/rallies";
import { POST as createSet } from "@/app/api/games/[gameId]/sets/route";
import { EntryType } from "@/entities/game";
import { useFakeAuth } from "../support/auth";
import { withFailPoint } from "../support/failpoint";
import { callRoute } from "../support/request";
import { playSets, storedGame } from "../support/recording";
import { seedGame } from "../support/seed";
import { makeRecordEntriesUseCase } from "@/infrastructure/di/usecases";
import { GameRepositoryImpl } from "@/infrastructure/db/repositories";

describe("a set-result write that fails after the deciding rally is stored", () => {
  beforeEach(() => useFakeAuth());

  it("keeps the rally's entry and reports the set result unconfirmed", async () => {
    const seeded = await seedGame();
    const created = await callRoute(createSet, {
      gameId: seeded.gameId,
      method: "POST",
      query: { si: 0 },
      body: {
        lineup: seeded.lineup,
        targetScore: 25,
        options: { serve: "home", time: { start: "10:00", end: "" } },
      },
    });
    expect(created.status).toBe(201);

    const output = await withFailPoint(
      "alwaysOn",
      { failCommands: ["findAndModify"], errorCode: 2 },
      () =>
        makeRecordEntriesUseCase().execute({
          params: { gameId: seeded.gameId, setIndex: 0 },
          data: ralliesTo(25, 20).map((rally) => ({
            ...rally,
            at: new Date(),
          })),
        }),
    );

    expect(output.setCompletionConfirmed).toBe(false);
    const game = await new GameRepositoryImpl().findById(seeded.gameId);
    expect(game!.sets[0]!.entries).toHaveLength(45);
    expect(game!.sets[0]!.entries.at(-1)!.id).toBe("e45");
    expect(game!.sets[0]!.result).toBeNull();
  });

  it("leaves the old result until the next write when a new winner opens the set", async () => {
    const seeded = await seedGame();
    await playSets(seeded, [25, 23]);
    const ref = { gameId: seeded.gameId, setIndex: 0 };
    const edit = (at: Date) =>
      makeRecordEntriesUseCase().execute({
        params: ref,
        data: [
          {
            type: EntryType.RALLY,
            id: "set-0-e48",
            seq: 47,
            at,
            away: { action: "attack-point" },
          },
        ],
      });

    const failed = await withFailPoint(
      "alwaysOn",
      { failCommands: ["findAndModify"], errorCode: 2 },
      () => edit(new Date("2026-03-01T11:00:00.000Z")),
    );

    expect(failed.setCompletionConfirmed).toBe(false);
    const stale = (await storedGame(seeded)).sets[0]!;
    expect(stale.entries.at(-1)).toMatchObject({
      away: { action: "attack-point" },
    });
    expect(stale.result?.winner).toBe("home");

    const retried = await edit(new Date("2026-03-01T11:00:00.000Z"));

    expect(retried.setCompletionConfirmed).toBe(true);
    expect((await storedGame(seeded)).sets[0]!.result).toBeNull();
  });
});
