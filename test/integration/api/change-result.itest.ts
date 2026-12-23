import { PUT as putMatchResult } from "@/app/api/games/[gameId]/result/route";
import { PUT as putSetResult } from "@/app/api/games/[gameId]/sets/result/route";
import { GameReason } from "@/entities/errors";
import {
  matchResultExpectation,
  setResultExpectation,
  type MatchResultRequest,
  type SetResultRequest,
} from "@/entities/result-command";
import { useFakeAuth } from "../support/auth";
import {
  addSet,
  playSets,
  recordRally,
  storedGame,
} from "../support/recording";
import { callRoute } from "../support/request";
import { readRawGame, seedGame, type SeededGame } from "../support/seed";

let seeded: SeededGame;

beforeEach(async () => {
  useFakeAuth();
  seeded = await seedGame();
});

const endSet = async (
  setIndex: number,
  requested: SetResultRequest,
  expected?: unknown,
) =>
  callRoute(putSetResult, {
    gameId: seeded.gameId,
    method: "PUT",
    query: { si: setIndex },
    body: {
      expected:
        expected ?? setResultExpectation(await storedGame(seeded), setIndex),
      requested,
    },
  });

const endMatch = async (requested: MatchResultRequest, expected?: unknown) =>
  callRoute(putMatchResult, {
    gameId: seeded.gameId,
    method: "PUT",
    body: {
      expected: expected ?? matchResultExpectation(await storedGame(seeded)),
      requested,
    },
  });

const results = async () => {
  const game = await storedGame(seeded);
  return {
    match: game.result,
    sets: game.sets.map((set) => set.result),
  };
};

describe("choosing results by hand", () => {
  it("keeps a chosen set result after a late rally and a corrected one", async () => {
    await playSets(seeded, [12, 8]);
    expect((await endSet(0, "away")).status).toBe(200);

    await recordRally(seeded, 0, [25, 8], 1);
    await recordRally(seeded, 0, [13, 8], 0);

    expect((await results()).sets).toEqual([
      { winner: "away", endedBy: "set" },
    ]);
  });

  it("keeps a chosen match result after a late rally", async () => {
    await playSets(seeded, [25, 8], [12, 8]);
    await endMatch({ winner: "draw", sets: [{ setIndex: 1, winner: "away" }] });

    await recordRally(seeded, 1, [25, 8], 1);

    expect((await results()).match).toEqual({
      winner: "draw",
      endedBy: "manual",
    });
  });

  it("does not let a second device overwrite the first without asking", async () => {
    await playSets(seeded, [12, 8]);
    const opened = setResultExpectation(await storedGame(seeded), 0);
    await endSet(0, "home", opened);

    const res = await endSet(0, "away", opened);

    expect(res.status).toBe(409);
    expect(res.json).toMatchObject({
      reason: GameReason.RESULT_CHANGED,
      current: { set: { winner: "home", endedBy: "set" }, match: null },
    });
    expect((await results()).sets[0]!.winner).toBe("home");
    expect(
      (await endSet(0, "away", (res.json as { current: unknown }).current))
        .status,
    ).toBe(200);
    expect((await results()).sets[0]!.winner).toBe("away");
  });

  it("succeeds when the requested result is already stored", async () => {
    await playSets(seeded, [12, 8]);
    const opened = setResultExpectation(await storedGame(seeded), 0);
    await endSet(0, "home", opened);
    const before = await readRawGame(seeded.gameId);

    expect((await endSet(0, "home", opened)).status).toBe(200);

    expect(await readRawGame(seeded.gameId)).toEqual(before);
  });

  it("raises the version of every set", async () => {
    await playSets(seeded, [12, 8], [3, 9]);
    const before = await readRawGame(seeded.gameId);

    await endSet(0, "home");

    const after = await readRawGame(seeded.gameId);
    expect(after!.sets.map((set: { ver: number }) => set.ver)).toEqual(
      before!.sets.map((set: { ver: number }) => set.ver + 1),
    );
  });

  it("undoes a match and reopens only the sets it ended", async () => {
    await playSets(seeded, [12, 8], [3, 9]);
    await endSet(0, "home");
    await endMatch({ winner: "draw", sets: [{ setIndex: 1, winner: "away" }] });

    expect((await endMatch(null)).status).toBe(200);

    expect(await results()).toEqual({
      match: null,
      sets: [{ winner: "home", endedBy: "set" }, null],
    });
  });

  it("ends a match without sets", async () => {
    const res = await endMatch({ winner: "draw", sets: [] });

    expect(res.status).toBe(200);
    expect((await results()).match?.winner).toBe("draw");
  });

  it("ends a match with a set in progress and an empty one, and undoes it exactly", async () => {
    await playSets(seeded, [25, 8], [12, 8]);
    await addSet(seeded, 2);
    const before = await results();

    await endMatch({ winner: "away", sets: [{ setIndex: 1, winner: "away" }] });
    expect((await results()).match).toEqual({
      winner: "away",
      endedBy: "manual",
    });
    await endMatch(null);

    expect(await results()).toEqual(before);
  });
});
