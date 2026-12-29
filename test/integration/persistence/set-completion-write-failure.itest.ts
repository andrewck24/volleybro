import { ralliesTo } from "@test/support/fixtures/rallies";
import { POST as createSet } from "@/app/api/games/[gameId]/sets/route";
import { useFakeAuth } from "../support/auth";
import { withFailPoint } from "../support/failpoint";
import { callRoute } from "../support/request";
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
});
