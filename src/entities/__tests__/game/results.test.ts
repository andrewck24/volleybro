import { createDerivableRally as rally } from "@test/support/fixtures/derivable-rally";
import {
  deriveGameResults,
  deriveResultChanges,
  deriveSetPhase,
  deriveSetsWon,
  isMatchEndedEarly,
  isSetEndedEarly,
  toScoredSet,
} from "@/entities/game";
import { byScore } from "@test/support/fixtures/results";

type ScoredSet = ReturnType<typeof toScoredSet>;

describe("set derivation", () => {
  describe("deriveSetPhase", () => {
    it("treats an existing set with no entries as in progress", () => {
      expect(
        deriveSetPhase({ targetScore: 25, entries: [] }, 0).isSetInProgress,
      ).toBe(true);
    });

    it("treats a set that was never created as not in progress", () => {
      expect(deriveSetPhase(undefined, 0).isSetInProgress).toBe(false);
    });

    it("reports set point at 24 with a lead", () => {
      for (const entry of [rally(true, 24, 20), rally(false, 20, 24)]) {
        expect(
          deriveSetPhase({ targetScore: 25, entries: [entry] }, 1),
        ).toEqual({
          isSetInProgress: true,
          isSetPoint: true,
        });
      }
    });

    it("ends the set at 25 with a two point lead", () => {
      expect(
        deriveSetPhase({ targetScore: 25, entries: [rally(true, 25, 20)] }, 1),
      ).toEqual({
        isSetInProgress: false,
        isSetPoint: false,
      });
    });

    it("keeps a deuce going", () => {
      expect(
        deriveSetPhase({ targetScore: 25, entries: [rally(true, 25, 24)] }, 1),
      ).toEqual({
        isSetInProgress: true,
        isSetPoint: true,
      });
    });

    it("ends the set at a lower target", () => {
      expect(
        deriveSetPhase({ targetScore: 15, entries: [rally(true, 15, 10)] }, 1)
          .isSetInProgress,
      ).toBe(false);
    });

    it.each([
      ["ended after its last rally", byScore(true), 1, false],
      [
        "in progress before its last rally, so it can be edited",
        byScore(true),
        0,
        true,
      ],
      ["in progress without a stored result", null, 1, true],
    ])(
      "treats a set without a target as %s",
      (_label, result, entryIndex, isSetInProgress) => {
        const set = { result, entries: [rally(true, 25, 10)] };
        expect(deriveSetPhase(set, entryIndex)).toEqual({
          isSetInProgress,
          isSetPoint: false,
        });
      },
    );
  });

  it.each([
    ["closed after its last rally", 1, false],
    ["open at an earlier rally, so that rally can be edited", 0, true],
  ])("treats a set ended by hand as %s", (_label, entryIndex, expected) => {
    const set = {
      targetScore: 25,
      result: { winner: "away" as const, endedBy: "set" as const },
      entries: [rally(true, 12, 8)],
    };
    expect(deriveSetPhase(set, entryIndex).isSetInProgress).toBe(expected);
  });

  describe("deriveSetsWon", () => {
    it("counts a finished set for whoever reached target with a two point lead", () => {
      const sets = [
        { targetScore: 25, entries: [rally(true, 25, 20)] },
        { targetScore: 25, entries: [rally(false, 10, 25)] },
      ];
      expect(deriveSetsWon(sets)).toEqual({ home: 1, away: 1 });
    });

    it("does not count a set still in progress", () => {
      const sets = [{ targetScore: 25, entries: [rally(true, 24, 20)] }];
      expect(deriveSetsWon(sets)).toEqual({ home: 0, away: 0 });
    });

    it("does not count a set with no entries yet", () => {
      const sets = [{ targetScore: 25, entries: [] }];
      expect(deriveSetsWon(sets)).toEqual({ home: 0, away: 0 });
    });

    it("judges each set by its own target", () => {
      const sets = [
        { targetScore: 21, entries: [rally(true, 21, 19)] },
        { targetScore: 25, entries: [rally(true, 21, 19)] },
        { targetScore: 15, entries: [rally(true, 15, 10)] },
      ];
      expect(deriveSetsWon(sets)).toEqual({ home: 2, away: 0 });
    });
  });

  describe("deriveGameResults", () => {
    const won = { targetScore: 25, entries: [rally(true, 25, 10)] };
    const lost = { targetScore: 25, entries: [rally(false, 10, 25)] };
    const open = { targetScore: 25, entries: [rally(true, 1, 0)] };
    const empty = { targetScore: 25, entries: [] };
    const given = (winner: "home" | "away", endedBy: "set" | "match") => ({
      winner,
      endedBy,
    });
    const gameOf = (
      setCount: number | null | undefined,
      sets: Parameters<typeof deriveGameResults>[0]["sets"],
      result: Parameters<typeof deriveGameResults>[0]["result"] = null,
    ) => ({ info: { scoring: { setCount } }, sets, result });

    it.each([
      ["without sets", 3, [], null],
      ["while one side has half or less", 3, [won, lost], null],
      ["once we have more than half", 3, [won, lost, won], "home"],
      ["once the opponent has more than half", 5, [lost, lost, lost], "away"],
      ["by its only set", 1, [won], "home"],
      ["at half of an even set count", 4, [won, won], null],
      ["from the sets won, beyond the format", 3, [won, won, lost], "home"],
      ["while a later set is in progress", 3, [won, won, open], null],
      ["when the next set has no rally yet", 3, [won, won, empty], "home"],
      [
        "with a set ended by hand",
        3,
        [won, { ...open, result: given("home", "set") }],
        "home",
      ],
      ["of a match stored without a set count", undefined, [won, won], "home"],
      ["without a set limit, by the sets won", null, [won, won, lost], "home"],
      ["without a set limit, level", null, [won, lost], "draw"],
      [
        "without a set limit, level with a set in progress",
        null,
        [won, lost, open],
        null,
      ],
      ["without a set limit, before any set counts", null, [empty], null],
    ])("judges a match %s", (_label, setCount, sets, winner) => {
      expect(deriveGameResults(gameOf(setCount, sets)).result).toEqual(
        winner && { winner, endedBy: "score" },
      );
    });

    it.each([
      ["a set is in progress", [open]],
      ["a later rally decides otherwise", [lost, lost]],
    ])("keeps a match result chosen by hand while %s", (_label, sets) => {
      const chosen = { winner: "draw" as const, endedBy: "manual" as const };
      expect(deriveGameResults(gameOf(3, sets, chosen)).result).toEqual(chosen);
    });

    it("keeps a set result chosen by hand whatever the rallies say", () => {
      const chosen = given("away", "set");
      expect(
        deriveGameResults(gameOf(3, [{ ...won, result: chosen }])).sets,
      ).toEqual([chosen]);
    });

    it("needs a two-point lead at and beyond the target", () => {
      const at = (home: number, away: number) => ({
        targetScore: 15,
        entries: [rally(home > away, home, away)],
      });
      expect(
        deriveGameResults(
          gameOf(5, [at(20, 19), at(15, 14), at(15, 13), at(23, 10)]),
        ).sets,
      ).toEqual([null, null, byScore(true), byScore(true)]);
    });

    it("ignores a stored score result the rallies no longer support", () => {
      expect(
        deriveGameResults(gameOf(3, [{ ...open, result: byScore(true) }])).sets,
      ).toEqual([null]);
    });

    it("keeps the stored result of a set without a target", () => {
      const stored = (result: ReturnType<typeof byScore> | null) => ({
        result,
        entries: [rally(true, 25, 10)],
      });
      expect(
        deriveGameResults(
          gameOf(3, [stored(byScore(false)), stored(null), lost]),
        ),
      ).toEqual({
        sets: [byScore(false), null, byScore(false)],
        result: null,
      });
    });
  });

  describe("ended early", () => {
    const scored = (
      home: number,
      away: number,
      result: ScoredSet["result"] = null,
    ): ScoredSet => ({
      lastScore: { home, away },
      targetScore: 25,
      result,
    });
    const bySet = { winner: "home" as const, endedBy: "set" as const };
    const manual = { winner: "home" as const, endedBy: "manual" as const };

    it.each([
      ["a set ended before the score decided it", scored(12, 8, bySet), true],
      ["a set whose score had already decided it", scored(25, 8, bySet), false],
      ["a set that was played out", scored(25, 8, byScore(true)), false],
    ])("reports %s", (_label, set, isEarly) => {
      expect(isSetEndedEarly(set)).toBe(isEarly);
    });

    it.each([
      ["ended before the sets decided it", 3, manual, [scored(25, 8)], true],
      ["still in progress", 3, null, [scored(12, 8, bySet)], false],
      [
        "chosen by hand after the sets decided it",
        1,
        manual,
        [scored(25, 8)],
        false,
      ],
      [
        "without a set limit, ended between sets",
        null,
        manual,
        [scored(25, 8)],
        false,
      ],
      ["played out", 1, byScore(true), [scored(25, 8)], false],
    ])("reports a match %s", (_label, setCount, result, sets, isEarly) => {
      expect(isMatchEndedEarly({ setCount, result, sets })).toBe(isEarly);
    });
  });

  describe("deriveResultChanges", () => {
    it("reports a saved match result that no longer holds, though every set result does", () => {
      const won = {
        result: byScore(true),
        targetScore: 25,
        entries: [rally(true, 25, 10)],
      };
      const game = {
        info: { scoring: { setCount: 3 } },
        result: byScore(true),
        sets: [
          won,
          won,
          { result: null, targetScore: 25, entries: [rally(true, 1, 0)] },
        ],
      };

      expect(deriveResultChanges(game, 2)).toEqual({
        results: { sets: [byScore(true), byScore(true), null], result: null },
        sets: [],
      });
    });
  });
});
