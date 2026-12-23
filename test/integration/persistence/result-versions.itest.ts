import { PUT as putSetResult } from "@/app/api/games/[gameId]/sets/result/route";
import { setResultExpectation } from "@/entities/result-command";
import { useFakeAuth } from "../support/auth";
import { playSets, storedGame } from "../support/recording";
import { callRoute } from "../support/request";
import { readRawGame, seedGame } from "../support/seed";

const versions = async (gameId: string) =>
  (await readRawGame(gameId))!.sets.map((set: { ver: number }) => set.ver);

describe("a result chosen by hand", () => {
  it("raises the version of every set", async () => {
    useFakeAuth();
    const seeded = await seedGame();
    await playSets(seeded, [12, 8], [3, 9]);
    const before = await versions(seeded.gameId);

    await callRoute(putSetResult, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: 0 },
      body: {
        expected: setResultExpectation(await storedGame(seeded), 0),
        requested: "home",
      },
    });

    expect(await versions(seeded.gameId)).toEqual(
      before.map((ver: number) => ver + 1),
    );
  });
});
