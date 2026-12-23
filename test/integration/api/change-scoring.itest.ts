import { PUT as changeScoring } from "@/app/api/games/[gameId]/scoring/route";
import { GameReason } from "@/entities/errors";
import type { RequestedScoring } from "@/entities/game";
import { silenceConsoleError } from "@test/support/http/route-request";
import { useFakeAuth } from "../support/auth";
import { addSet, playSets, storedGame } from "../support/recording";
import { callRoute } from "../support/request";
import { seedGame, type SeededGame } from "../support/seed";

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
let consoleSpy: ReturnType<typeof silenceConsoleError>;

const change = (expected: object, requested: object) =>
  callRoute(changeScoring, {
    gameId: seeded.gameId,
    method: "PUT",
    body: { expected, requested },
  });

beforeEach(async () => {
  consoleSpy = silenceConsoleError();
  useFakeAuth();
  seeded = await seedGame();
});
afterEach(() => consoleSpy.mockRestore());

describe("PUT /api/games/:id/scoring", () => {
  it("decides and reopens the match as the set count changes", async () => {
    await change(bestOf(3), bestOf(5));
    await playSets(seeded, [25, 20], [20, 25], [25, 20]);
    expect((await storedGame(seeded)).result).toBeNull();

    const res = await change(bestOf(5), bestOf(3));
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({
      result: { winner: "home" },
      info: { scoring: bestOf(3) },
    });
    expect((await storedGame(seeded)).result?.winner).toBe("home");

    expect((await change(bestOf(3), bestOf(5))).status).toBe(200);
    expect((await storedGame(seeded)).result).toBeNull();
  });

  it("leaves the targets, results and entries of existing sets as they are", async () => {
    await playSets(seeded, [25, 20], [10, 5]);
    const before = (await storedGame(seeded)).sets;
    const requested = bestOf(3, { targetScore: 21, decidingSetPoints: 11 });

    const res = await change(bestOf(3), requested);

    expect(res.status).toBe(200);
    const { info, sets } = await storedGame(seeded);
    expect(info.scoring).toEqual(requested);
    expect(sets).toEqual(before);
  });

  it("changes the format of a match without sets", async () => {
    expect((await change(bestOf(3), bestOf(1))).status).toBe(200);

    const { info, result } = await storedGame(seeded);
    expect(info.scoring.setCount).toBe(1);
    expect(result).toBeNull();
  });

  it("refuses a format below the number of started sets", async () => {
    await playSets(seeded, [25, 20], [3, 1]);
    const before = await storedGame(seeded);

    const res = await change(bestOf(3), bestOf(1));

    expect(res.status).toBe(400);
    expect(res.json).toMatchObject({
      reason: GameReason.SET_COUNT_BELOW_STARTED,
    });
    expect(await storedGame(seeded)).toEqual(before);
  });

  it.each([
    ["set count", { setCount: 5 }],
    ["default target", { targetScore: 21 }],
    ["deciding points", { decidingSetPoints: 11 }],
  ])(
    "refuses a stale expected %s and answers with the current format",
    async (_label, difference) => {
      const res = await change(bestOf(3, difference), bestOf(1));

      expect(res.status).toBe(409);
      expect(res.json).toEqual({
        code: "CONFLICT",
        reason: GameReason.SCORING_CHANGED,
        current: bestOf(3),
      });
      expect((await storedGame(seeded)).info.scoring).toEqual(bestOf(3));
    },
  );
});

describe("adding a set to a match that has no room for it", () => {
  it("refuses a set in a decided match until a change reopens it", async () => {
    await playSets(seeded, [25, 20], [25, 20]);

    const refused = await addSet(seeded, 2);
    expect(refused.status).toBe(400);
    expect(refused.json).toMatchObject({ reason: GameReason.MATCH_DECIDED });
    expect((await storedGame(seeded)).sets).toHaveLength(2);

    await change(bestOf(3), bestOf(5));
    expect((await addSet(seeded, 2)).status).toBe(201);
  });

  it("refuses a set beyond the set count of an undecided match", async () => {
    await change(bestOf(3), bestOf(1));
    await playSets(seeded, [10, 5]);

    const res = await addSet(seeded, 1);

    expect(res.status).toBe(400);
    expect(res.json).toMatchObject({ reason: GameReason.SET_COUNT_REACHED });
    expect((await storedGame(seeded)).sets).toHaveLength(1);
  });
});
