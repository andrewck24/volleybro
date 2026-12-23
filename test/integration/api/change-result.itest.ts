import { PUT as putMatchResult } from "@/app/api/games/[gameId]/result/route";
import { PUT as putSetResult } from "@/app/api/games/[gameId]/sets/result/route";
import { GameReason } from "@/entities/errors";
import {
  matchResultExpectation,
  setResultExpectation,
  type MatchResultRequest,
  type SetResultRequest,
} from "@/entities/result-command";
import { Game as GameModel } from "@/infrastructure/db/mongoose/schemas/game";
import { useFakeAuth } from "../support/auth";
import {
  addSet,
  playSets,
  recordRally,
  storedGame,
} from "../support/recording";
import { callRoute } from "../support/request";
import { seedGame, type SeededGame } from "../support/seed";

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
    const before = await storedGame(seeded);

    expect((await endSet(0, "home", opened)).status).toBe(200);

    expect(await storedGame(seeded)).toEqual(before);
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

describe("ending a match while another client records", () => {
  const openSecondSet = async () => {
    await playSets(seeded, [25, 8]);
    await addSet(seeded, 1);
    return matchResultExpectation(await storedGame(seeded));
  };

  it("refuses a request that leaves out a set with rallies", async () => {
    const opened = await openSecondSet();
    await recordRally(seeded, 1, [5, 3], 0);
    const before = await storedGame(seeded);

    const res = await endMatch({ winner: "home", sets: [] }, opened);

    expect(res.status).toBe(409);
    expect(res.json).toMatchObject({ reason: GameReason.UNLISTED_SET });
    expect(await storedGame(seeded)).toEqual(before);
  });

  it("refuses when the rally lands between the read and the write", async () => {
    const opened = await openSecondSet();
    const write = GameModel.findOneAndUpdate.bind(GameModel);
    const spy = jest
      .spyOn(GameModel, "findOneAndUpdate")
      .mockImplementationOnce((...args) => {
        const query = write(...args);
        const exec = query.exec.bind(query);
        query.exec = (async () => {
          await recordRally(seeded, 1, [5, 3], 0);
          return exec();
        }) as typeof query.exec;
        return query;
      });

    const res = await endMatch({ winner: "home", sets: [] }, opened);
    spy.mockRestore();

    expect(res.status).toBe(409);
    expect((await results()).match).toBeNull();
  });

  it("succeeds when the ending is already stored", async () => {
    await openSecondSet();
    await endMatch({ winner: "home", sets: [] });
    await recordRally(seeded, 1, [5, 3], 0);

    expect((await endMatch({ winner: "home", sets: [] })).status).toBe(200);
  });

  it("rejects a set that does not exist, even on an ended match", async () => {
    await openSecondSet();
    await endMatch({ winner: "home", sets: [] });
    const before = await storedGame(seeded);

    const res = await endMatch({
      winner: "home",
      sets: [{ setIndex: 7, winner: "home" }],
    });

    expect(res.status).toBe(400);
    expect(await storedGame(seeded)).toEqual(before);
  });
});
