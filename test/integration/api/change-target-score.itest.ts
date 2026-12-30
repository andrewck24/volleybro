import { PUT as changeTarget } from "@/app/api/games/[gameId]/sets/target/route";
import { GameReason } from "@/entities/errors";
import { silenceConsoleError } from "@test/support/http/route-request";
import { useFakeAuth } from "../support/auth";
import {
  endMatch,
  playSets,
  recordUpTo,
  storedGame,
} from "../support/recording";
import { callRoute } from "../support/request";
import { seedGame, type SeededGame } from "../support/seed";

describe("PUT /api/games/:id/sets/target", () => {
  let seeded: SeededGame;
  let consoleSpy: ReturnType<typeof silenceConsoleError>;

  beforeEach(async () => {
    consoleSpy = silenceConsoleError();
    useFakeAuth();
    seeded = await seedGame();
  });
  afterEach(() => consoleSpy.mockRestore());

  const change = (setIndex: number, expected: number, requested: number) =>
    callRoute(changeTarget, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: setIndex },
      body: { expected, requested },
    });

  it("finishes a set whose score already reaches the new target", async () => {
    await playSets(seeded, [23, 10]);

    const res = await change(0, 25, 21);

    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({
      sets: [{ targetScore: 21, result: { winner: "home" } }],
    });
    expect((await storedGame(seeded)).sets[0]).toMatchObject({
      targetScore: 21,
      result: { winner: "home" },
    });
  });

  it("keeps a set open until someone leads by two", async () => {
    await playSets(seeded, [20, 19]);

    expect((await change(0, 25, 15)).status).toBe(200);

    expect((await storedGame(seeded)).sets[0]).toMatchObject({
      targetScore: 15,
      result: null,
    });
  });

  it("reopens a finished set and the match it decided, and keeps every entry", async () => {
    await playSets(seeded, [25, 20], [25, 20]);
    const before = await storedGame(seeded);
    expect(before.result?.winner).toBe("home");

    expect((await change(0, 25, 30)).status).toBe(200);

    const after = await storedGame(seeded);
    expect(after.result).toBeNull();
    expect(after.sets.map(({ result }) => result?.winner)).toEqual([
      undefined,
      "home",
    ]);
    expect(after.sets.map(({ entries }) => entries)).toEqual(
      before.sets.map(({ entries }) => entries),
    );
  });

  it("opens a match ended by hand with its set, and leaves the other sets over", async () => {
    await playSets(seeded, [25, 23], [12, 8]);
    await endMatch(seeded, {
      winner: "home",
      sets: [{ setIndex: 1, winner: "away" }],
    });

    const res = await change(0, 25, 30);

    expect(res.status).toBe(200);
    const stored = await storedGame(seeded);
    expect(stored.result).toBeNull();
    expect(stored.sets.map(({ result }) => result)).toEqual([
      null,
      { winner: "away", endedBy: "set" },
    ]);
    await recordUpTo(seeded, 0, [30, 23]);
    expect((await storedGame(seeded)).sets[0]!.result?.winner).toBe("home");
  });

  it("opens a set that ended with the match when its target is raised, and goes on", async () => {
    await playSets(seeded, [12, 8], [7, 9]);
    await endMatch(seeded, {
      winner: "home",
      sets: [
        { setIndex: 0, winner: "home" },
        { setIndex: 1, winner: "away" },
      ],
    });

    expect((await change(0, 25, 30)).status).toBe(200);

    const stored = await storedGame(seeded);
    expect(stored.result).toBeNull();
    expect(stored.sets.map(({ result }) => result)).toEqual([
      null,
      { winner: "away", endedBy: "set" },
    ]);
    await recordUpTo(seeded, 0, [30, 8]);
    expect((await storedGame(seeded)).sets[0]!.result).toEqual({
      winner: "home",
      endedBy: "score",
    });
  });

  it("leaves a match ended by hand when its set is still over", async () => {
    await playSets(seeded, [25, 10]);
    await endMatch(seeded, { winner: "draw", sets: [] });

    expect((await change(0, 25, 20)).status).toBe(200);

    expect((await storedGame(seeded)).result).toEqual({
      winner: "draw",
      endedBy: "manual",
    });
  });

  it("confirms the result of a set that was reopened and finished again", async () => {
    await playSets(seeded, [25, 20]);
    await change(0, 25, 26);

    const output = await recordUpTo(seeded, 0, [26, 20]);

    expect(output.setCompletionConfirmed).toBe(true);
    expect((await storedGame(seeded)).sets[0]!.result?.winner).toBe("home");
  });

  it("refuses a stale expected value and answers with the current one", async () => {
    await playSets(seeded, [10, 5]);
    await change(0, 25, 21);

    const res = await change(0, 25, 15);

    expect(res.status).toBe(409);
    expect(res.json).toEqual({
      code: "CONFLICT",
      reason: GameReason.TARGET_SCORE_CHANGED,
      current: 21,
    });
    expect((await storedGame(seeded)).sets[0]!.targetScore).toBe(21);
  });

  it("lets only one of two people who opened the same value save", async () => {
    await playSets(seeded, [10, 5]);

    const results = await Promise.all([change(0, 25, 21), change(0, 25, 15)]);

    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    const winner = results.find(({ status }) => status === 200)!;
    const [set] = (await storedGame(seeded)).sets;
    expect(winner.json).toMatchObject({
      sets: [{ targetScore: set!.targetScore }],
    });
  });

  it("answers 404 for a set that does not exist", async () => {
    await playSets(seeded, [10, 5]);

    const res = await change(1, 25, 21);

    expect(res.status).toBe(404);
    expect(res.json).toMatchObject({ reason: GameReason.SET_NOT_FOUND });
    expect((await storedGame(seeded)).sets).toHaveLength(1);
  });
});
