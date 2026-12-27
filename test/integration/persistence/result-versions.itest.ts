import { setResultExpectation } from "@/entities/result-command";
import { useFakeAuth } from "../support/auth";
import { playSets, storedGame } from "../support/recording";
import { readRawGame, seedGame } from "../support/seed";
import { GameRepositoryImpl } from "@/infrastructure/db/repositories";

const games = () => new GameRepositoryImpl();

const versions = async (gameId: string) =>
  (await readRawGame(gameId))!.sets.map((set: { ver: number }) => set.ver);

describe("a result chosen by hand", () => {
  it("raises the version of every set", async () => {
    useFakeAuth();
    const seeded = await seedGame();
    await playSets(seeded, [12, 8], [3, 9]);
    const before = await versions(seeded.gameId);

    await games().changeSetResult(
      { gameId: seeded.gameId, setIndex: 0 },
      {
        expected: setResultExpectation(await storedGame(seeded), 0),
        requested: "home",
      },
    );

    expect(await versions(seeded.gameId)).toEqual(
      before.map((ver: number) => ver + 1),
    );
  });
});
