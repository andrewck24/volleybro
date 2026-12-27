import { PUT as writeEntries } from "@/app/api/games/[gameId]/sets/entries/route";
import { PUT as changeTarget } from "@/app/api/games/[gameId]/sets/target/route";
import { EntryType, MoveType } from "@/entities/game";
import { GameReason } from "@/entities/errors";
import { silenceConsoleError } from "@test/support/http/route-request";
import { useFakeAuth } from "../support/auth";
import { playSets, recordRally, storedGame } from "../support/recording";
import { callRoute } from "../support/request";
import { seedGame, type SeededGame } from "../support/seed";

describe("PUT /api/games/:id/sets/entries changing a rally's winner", () => {
  let seeded: SeededGame;
  let consoleSpy: ReturnType<typeof silenceConsoleError>;

  beforeEach(async () => {
    consoleSpy = silenceConsoleError();
    useFakeAuth();
    seeded = await seedGame();
  });
  afterEach(() => consoleSpy.mockRestore());

  const giveToAway = (
    setIndex: number,
    [home, away]: [number, number],
    seq = 0,
  ) =>
    callRoute(writeEntries, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: setIndex },
      body: [
        {
          type: EntryType.RALLY,
          id: `set-${setIndex}-rally-${seq}`,
          seq,
          at: "2026-03-01T11:00:00.000Z",
          win: false,
          home: { score: home, type: MoveType.ATTACK, num: 0 },
          away: { score: away, type: MoveType.ATTACK, num: 0 },
        },
      ],
    });

  it("saves the result again for a set that stays over", async () => {
    await playSets(seeded, [23, 10]);
    await callRoute(changeTarget, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: 0 },
      body: { expected: 25, requested: 15 },
    });

    expect((await giveToAway(0, [22, 11])).status).toBe(200);

    const [set] = (await storedGame(seeded)).sets;
    expect(set).toMatchObject({
      entries: [{ win: false, home: { score: 22 } }],
      result: { winner: "home", endedBy: "score" },
    });
  });

  it("opens a set that is no longer over, and recording goes on", async () => {
    await playSets(seeded, [25, 23]);

    expect((await giveToAway(0, [24, 24])).status).toBe(200);

    expect((await storedGame(seeded)).sets[0]!.result).toBeNull();
    await recordRally(seeded, 0, [25, 24], 1);
    await recordRally(seeded, 0, [26, 24], 2);
    expect((await storedGame(seeded)).sets[0]!.result?.winner).toBe("home");
  });

  it("opens the match again when the last set of the match opens", async () => {
    await playSets(seeded, [25, 20], [25, 23]);
    expect((await storedGame(seeded)).result?.winner).toBe("home");

    expect((await giveToAway(1, [24, 24])).status).toBe(200);

    const game = await storedGame(seeded);
    expect(game.result).toBeNull();
    expect(game.sets.map(({ result }) => result?.winner)).toEqual([
      "home",
      undefined,
    ]);
  });

  it("leaves the rallies of a next set as they were", async () => {
    await playSets(seeded, [25, 23], [10, 5]);
    const before = await storedGame(seeded);

    expect((await giveToAway(0, [24, 24])).status).toBe(200);

    const after = await storedGame(seeded);
    expect(after.sets.map(({ result }) => result)).toEqual([null, null]);
    expect(after.sets[1]!.entries).toEqual(before.sets[1]!.entries);
  });

  it("refuses the winner of an earlier rally and changes nothing", async () => {
    await playSets(seeded, [24, 23]);
    await recordRally(seeded, 0, [25, 23], 1);
    const before = await storedGame(seeded);

    const res = await giveToAway(0, [23, 24]);

    expect(res.status).toBe(400);
    expect(res.json).toMatchObject({
      reason: GameReason.ENTRY_WINNER_CHANGED,
    });
    expect(await storedGame(seeded)).toEqual(before);
  });
});
