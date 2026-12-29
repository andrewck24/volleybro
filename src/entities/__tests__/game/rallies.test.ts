import {
  EntryType,
  type Rally,
  type RallySides,
  type ScoringAction,
  isAllowedRally,
  isHomeServingAtEntry,
  runningScores,
  scoreAt,
  winnerOf,
} from "@/entities/game";
import { createRecordedSubstitution } from "@test/support/fixtures/entries";
import { rallyWonBy } from "@test/support/fixtures/rallies";

const PLAYERLESS: ScoringAction[] = ["rotation-fault", "penalty"];

const sides = (
  home: ScoringAction | null,
  away: ScoringAction | null,
): RallySides => ({
  ...(home && {
    home: {
      action: home,
      ...(!PLAYERLESS.includes(home) && { gamePlayerId: "p1" }),
    },
  }),
  ...(away && { away: { action: away } }),
});

const won = { type: EntryType.RALLY, ...rallyWonBy("home") };
const lost = { type: EntryType.RALLY, ...rallyWonBy("away") };

describe("isAllowedRally and winnerOf", () => {
  it.each<[ScoringAction | null, ScoringAction | null, "home" | "away"]>([
    ["serve-point", "reception-fault", "home"],
    ["block-point", "attack-fault", "home"],
    ["attack-point", "block-fault", "home"],
    ["attack-point", "defense-fault", "home"],
    ["reception-fault", "serve-point", "away"],
    ["attack-fault", "block-point", "away"],
    ["block-fault", "attack-point", "away"],
    ["defense-fault", "attack-point", "away"],
    ["serve-point", null, "home"],
    ["block-point", null, "home"],
    ["attack-point", null, "home"],
    ["serve-fault", null, "away"],
    ["block-fault", null, "away"],
    ["attack-fault", null, "away"],
    ["reception-fault", null, "away"],
    ["defense-fault", null, "away"],
    ["setting-fault", null, "away"],
    ["rotation-fault", null, "away"],
    ["penalty", null, "away"],
    [null, "serve-point", "away"],
    [null, "attack-point", "away"],
    [null, "serve-fault", "home"],
    [null, "block-fault", "home"],
    [null, "attack-fault", "home"],
    [null, "reception-fault", "home"],
    [null, "defense-fault", "home"],
    [null, "setting-fault", "home"],
    [null, "rotation-fault", "home"],
    [null, "penalty", "home"],
  ])("takes %s beside %s, won by %s", (home, away, winner) => {
    expect(isAllowedRally(sides(home, away))).toBe(true);
    expect(winnerOf(sides(home, away))).toBe(winner);
  });

  it.each<[ScoringAction | null, ScoringAction | null]>([
    [null, null],
    [null, "block-point"],
    ["serve-point", "block-fault"],
    ["block-point", "defense-fault"],
    ["attack-point", "reception-fault"],
    ["attack-point", "attack-point"],
    ["serve-fault", "attack-point"],
    ["setting-fault", "attack-point"],
    ["serve-fault", "attack-fault"],
    ["rotation-fault", "attack-point"],
    ["attack-point", "penalty"],
  ])("refuses %s beside %s", (home, away) => {
    expect(isAllowedRally(sides(home, away))).toBe(false);
  });

  it.each<[string, RallySides]>([
    ["our point without its player", { home: { action: "serve-point" } }],
    ["our fault without its player", { home: { action: "defense-fault" } }],
    [
      "our rotation fault with a player",
      { home: { action: "rotation-fault", gamePlayerId: "p1" } },
    ],
    [
      "the opponent's penalty with a player",
      { away: { action: "penalty", gamePlayerId: "p1" } },
    ],
  ])("refuses %s", (_name, rally) => {
    expect(isAllowedRally(rally)).toBe(false);
  });

  it("takes an opponent's action with or without a player", () => {
    const named: Rally = {
      away: { action: "serve-fault", gamePlayerId: "a1" },
    };
    expect(isAllowedRally(named)).toBe(true);
  });
});

describe("the running score", () => {
  const substitution = createRecordedSubstitution();
  const entries = [won, substitution, lost, won];

  it("adds one point per rally and holds it across other entries", () => {
    expect(runningScores(entries)).toEqual([
      { home: 1, away: 0 },
      { home: 1, away: 0 },
      { home: 1, away: 1 },
      { home: 2, away: 1 },
    ]);
  });

  it.each([
    [0, { home: 0, away: 0 }],
    [3, { home: 1, away: 1 }],
    [4, { home: 2, away: 1 }],
  ])("gives the score before entry %i", (entryIndex, expected) => {
    expect(scoreAt(entries, entryIndex)).toEqual(expected);
  });

  it("is 0:0 for a set without entries", () => {
    expect(scoreAt(undefined, 0)).toEqual({ home: 0, away: 0 });
  });
});

describe("isHomeServingAtEntry", () => {
  it.each([
    ["home", true],
    ["away", false],
  ] as const)(
    "falls back to the set's serve option %s with no rally yet",
    (serve, expected) => {
      expect(
        isHomeServingAtEntry(
          { options: { serve }, entries: [createRecordedSubstitution()] },
          1,
        ),
      ).toBe(expected);
    },
  );

  it.each([
    ["home", [won, lost, createRecordedSubstitution()], false],
    ["away", [lost, won], true],
  ] as const)(
    "gives the serve to the winner of the previous rally (first serve %s)",
    (serve, entries, expected) => {
      expect(
        isHomeServingAtEntry({ options: { serve }, entries }, entries.length),
      ).toBe(expected);
    },
  );
});
