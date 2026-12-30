import { PUT as writeEntries } from "@/app/api/games/[gameId]/sets/entries/route";
import { PUT as changeTarget } from "@/app/api/games/[gameId]/sets/target/route";
import { EntryType } from "@/entities/game";
import { GameReason } from "@/entities/errors";
import { Game as GameModel } from "@/infrastructure/db/mongoose/schemas/game";
import { silenceConsoleError } from "@test/support/http/route-request";
import { useFakeAuth } from "../support/auth";
import { withFailPoint } from "../support/failpoint";
import {
  endMatch,
  playSets,
  recordUpTo,
  storedGame,
} from "../support/recording";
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
    seq: number,
    at = "2026-03-01T11:00:00.000Z",
  ) =>
    callRoute(writeEntries, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: setIndex },
      body: [
        {
          type: EntryType.RALLY,
          id: `set-${setIndex}-e${seq + 1}`,
          seq,
          at,
          away: { action: "attack-point" },
        },
      ],
    });

  it("keeps the result of a set that stays over", async () => {
    await playSets(seeded, [23, 10]);
    await callRoute(changeTarget, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: 0 },
      body: { expected: 25, requested: 15 },
    });

    expect((await giveToAway(0, 32)).status).toBe(200);

    const [set] = (await storedGame(seeded)).sets;
    expect(set!.entries.at(-1)).toMatchObject({
      away: { action: "attack-point" },
    });
    expect(set!.entries.at(-1)).not.toHaveProperty("home");
    expect(set!.result).toEqual({ winner: "home", endedBy: "score" });
  });

  it("stores the same change once when it is sent again after a lost answer", async () => {
    await playSets(seeded, [25, 23]);
    await giveToAway(0, 47);

    const again = await giveToAway(0, 47, "2026-03-01T11:01:00.000Z");

    expect(again.status).toBe(200);
    const [set] = (await storedGame(seeded)).sets;
    expect(set!.entries).toHaveLength(48);
    expect(set!.entries[47]).toMatchObject({
      away: { action: "attack-point" },
      editedAt: new Date("2026-03-01T11:01:00.000Z"),
    });
    expect(set!.result).toBeNull();
  });

  it("opens a set that is no longer over, and recording goes on", async () => {
    await playSets(seeded, [25, 23]);

    expect((await giveToAway(0, 47)).status).toBe(200);

    expect((await storedGame(seeded)).sets[0]!.result).toBeNull();
    await recordUpTo(seeded, 0, [26, 24]);
    expect((await storedGame(seeded)).sets[0]!.result?.winner).toBe("home");
  });

  it("opens the match again when the last set of the match opens", async () => {
    await playSets(seeded, [25, 20], [25, 23]);
    expect((await storedGame(seeded)).result?.winner).toBe("home");

    expect((await giveToAway(1, 47)).status).toBe(200);

    const game = await storedGame(seeded);
    expect(game.result).toBeNull();
    expect(game.sets.map(({ result }) => result?.winner)).toEqual([
      "home",
      undefined,
    ]);
  });

  describe("in a match ended by hand", () => {
    const manual = { winner: "home", endedBy: "manual" };
    const endByHand = () =>
      endMatch(seeded, {
        winner: "home",
        sets: [{ setIndex: 1, winner: "away" }],
      });

    beforeEach(async () => {
      await playSets(seeded, [25, 23], [12, 8]);
      await endByHand();
    });

    it("opens the match with the set and leaves the other sets over", async () => {
      expect((await giveToAway(0, 47)).status).toBe(200);

      const stored = await storedGame(seeded);
      expect(stored.result).toBeNull();
      expect(stored.sets.map(({ result }) => result)).toEqual([
        null,
        { winner: "away", endedBy: "set" },
      ]);
    });

    it("leaves the match over when the same change is sent again after it was ended once more", async () => {
      await giveToAway(0, 47);
      await endMatch(seeded, {
        winner: "home",
        sets: [{ setIndex: 0, winner: "home" }],
      });

      const again = await giveToAway(0, 47, "2026-03-01T11:01:00.000Z");

      expect(again.status).toBe(200);
      expect((await storedGame(seeded)).result).toEqual(manual);
    });

    it("leaves the match over when a late new rally makes the set go on", async () => {
      expect((await giveToAway(0, 48)).status).toBe(200);

      const stored = await storedGame(seeded);
      expect(stored.sets[0]!.entries).toHaveLength(49);
      expect(stored.sets[0]!.result).toBeNull();
      expect(stored.result).toEqual(manual);
    });

    it("stores neither the rally nor the results when the results cannot be written", async () => {
      const before = await storedGame(seeded);

      const res = await withFailPoint(
        { skip: 1 },
        { failCommands: ["update"], errorCode: 2 },
        () => giveToAway(0, 47),
      );

      expect(res.status).toBe(500);
      expect(await storedGame(seeded)).toEqual(before);
    });
  });

  it("opens a match that is ended by hand while the rally is being written", async () => {
    await playSets(seeded, [25, 23], [12, 8]);
    const bulkWrite = GameModel.bulkWrite.bind(GameModel);
    const spy = vi
      .spyOn(GameModel, "bulkWrite")
      .mockImplementationOnce(async (...args) => {
        const ended = await endMatch(seeded, {
          winner: "home",
          sets: [{ setIndex: 1, winner: "away" }],
        });
        expect(ended.status).toBe(200);
        return bulkWrite(...args);
      });

    expect((await giveToAway(0, 47)).status).toBe(200);

    expect(spy.mock.calls.length).toBeGreaterThan(1);
    const stored = await storedGame(seeded);
    expect(stored.result).toBeNull();
    expect(stored.sets.map(({ result }) => result)).toEqual([
      null,
      { winner: "away", endedBy: "set" },
    ]);
  });

  it("leaves the rallies of a next set as they were", async () => {
    await playSets(seeded, [25, 23], [10, 5]);
    const before = await storedGame(seeded);

    expect((await giveToAway(0, 47)).status).toBe(200);

    const after = await storedGame(seeded);
    expect(after.sets.map(({ result }) => result)).toEqual([null, null]);
    expect(after.sets[1]!.entries).toEqual(before.sets[1]!.entries);
  });

  it("refuses the winner of an earlier rally and changes nothing", async () => {
    await playSets(seeded, [25, 23]);
    const before = await storedGame(seeded);

    const res = await giveToAway(0, 46);

    expect(res.status).toBe(400);
    expect(res.json).toMatchObject({
      reason: GameReason.ENTRY_WINNER_CHANGED,
    });
    expect(await storedGame(seeded)).toEqual(before);
  });
});
