import { applyMatchResult, applySetResult } from "@/entities/game";
import {
  describeResultChange,
  withKnownEntries,
  withTargetScore,
} from "@/lib/features/game/helpers";
import type { GameView } from "@/lib/features/game/types";
import {
  createScoredGame,
  createScoredSet,
} from "@test/support/fixtures/scored-game";

describe("describeResultChange", () => {
  const gameOf = (
    result: GameView["result"],
    ...sets: Parameters<typeof createScoredGame>
  ) => {
    const game = createScoredGame(...sets);
    return {
      ...game,
      info: { ...game.info, format: { ...game.info.format, maxSets: 3 } },
      result,
    } as unknown as GameView;
  };
  const won = () => createScoredSet(25, 23, { win: true });

  it("names the opened set and the match when a target opens a match ended by hand", () => {
    const before = gameOf({ winner: "home", endedBy: "manual" }, won());

    expect(
      describeResultChange(before, withTargetScore(before, 0, 30)),
    ).toMatchObject({
      action: "恢復比賽",
      opened: [0],
      ended: [],
      note: "這一局的勝負會取消，可以繼續記錄。整場比賽會恢復進行中。",
    });
  });

  it("names every set of the match when a target opens a set that ended with it", () => {
    const withTheMatch = { winner: "home", endedBy: "match" } as const;
    const before = gameOf(
      { winner: "home", endedBy: "manual" },
      { ...createScoredSet(12, 10), result: withTheMatch },
      { ...createScoredSet(5, 3), result: withTheMatch },
    );

    expect(
      describeResultChange(before, withTargetScore(before, 0, 30)),
    ).toMatchObject({
      action: "恢復比賽",
      opened: [0],
      note: expect.stringContaining("整場比賽會恢復進行中。"),
      cards: [
        { label: "第 1 局", winner: null },
        { label: "第 2 局", winner: "home" },
        { label: "局數", winner: null },
      ],
    });
  });

  it("names the set that a lower target ends", () => {
    const before = gameOf(null, won(), createScoredSet(21, 10));

    expect(
      describeResultChange(before, withTargetScore(before, 1, 21)),
    ).toMatchObject({ opened: [], ended: [1] });
  });

  it("names a set that ends in a match ended by hand", () => {
    const before = gameOf(
      { winner: "home", endedBy: "manual" },
      createScoredSet(21, 10),
    );

    expect(
      describeResultChange(before, withTargetScore(before, 0, 21)),
    ).toMatchObject({ opened: [], ended: [0] });
  });

  it("leaves out a set that was in progress before the change", () => {
    const before = gameOf(null, won(), createScoredSet(15, 10));

    expect(
      describeResultChange(before, withTargetScore(before, 0, 30))!.opened,
    ).toEqual([0]);
  });

  it("opens no set when only the winner changes and the match goes on", () => {
    const before = gameOf({ winner: "home", endedBy: "score" }, won(), won());

    expect(
      describeResultChange(before, applySetResult(before, 1, "away"), {
        setIndex: 1,
      }),
    ).toMatchObject({ opened: [], ended: [] });
  });

  it("ends and opens a set without rallies together with its match", () => {
    const before = gameOf(null, won(), createScoredSet(0, 0));
    const over = applyMatchResult(before, { winner: "home", sets: [] });

    expect(describeResultChange(before, over, "match").ended).toEqual([1]);
    expect(
      describeResultChange(over, applyMatchResult(over, null), "match").opened,
    ).toEqual([1]);
  });
});

describe("withKnownEntries", () => {
  it("leaves a finished set without a result while the server has not stored one", () => {
    const saved = createScoredGame(
      createScoredSet(25, 10, { win: null }),
    ) as unknown as GameView;

    expect(withKnownEntries(saved, saved).sets[0]!.result).toBeNull();
  });
});
