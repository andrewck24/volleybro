import { ralliesTo, rallyTo } from "@test/support/fixtures/rallies";
import {
  applyMatchResult,
  applySetResult,
  applyTargetScore,
  isExpectedMatchResult,
  isExpectedSetResult,
  isNewSetConfirmed,
  matchResultExpectation,
  newSetConfirmation,
  openMatchWithEntries,
  openMatchWithSet,
  prepareGameForNewSet,
  setResultExpectation,
  type MatchResult,
  type SetResult,
} from "@/entities/game";

type TestSet = {
  result?: SetResult | null;
  targetScore?: number;
  entries: ReturnType<typeof ralliesTo>;
};

const at = (home: number, away: number, set: Partial<TestSet> = {}) => ({
  targetScore: 25,
  entries: ralliesTo(home, away),
  ...set,
});

const empty: TestSet = { targetScore: 25, entries: [] };

const gameOf = (
  sets: TestSet[],
  maxSets: number | null = 3,
  result: MatchResult | null = null,
) => ({ info: { format: { maxSets } }, sets, result });

const by = <W extends string, E extends string>(winner: W, endedBy: E) => ({
  winner,
  endedBy,
});

const winners = (game: { sets: { result?: SetResult | null }[] }) =>
  game.sets.map(({ result }) => result && `${result.winner}:${result.endedBy}`);

describe("ending and undoing a set", () => {
  it("ends an open set with the chosen winner, even the trailing one", () => {
    const next = applySetResult(gameOf([at(12, 8)]), 0, "away");

    expect(winners(next)).toEqual(["away:set"]);
  });

  it("changes nothing when the set already has that winner", () => {
    const game = gameOf([at(25, 8)]);

    expect(applySetResult(game, 0, "home")).toBe(game);
  });

  it("marks a result changed after the score decided it as chosen by hand", () => {
    const next = applySetResult(gameOf([at(25, 8)]), 0, "away");

    expect(winners(next)).toEqual(["away:set"]);
  });

  it("keeps how a set ended with the match when its winner is changed", () => {
    const game = gameOf([at(12, 8, { result: by("home", "match") })]);

    expect(winners(applySetResult(game, 0, "away"))).toEqual(["away:match"]);
  });

  it("undoes back to the state before the set was ended", () => {
    const before = applySetResult(gameOf([at(12, 8), empty]), 0, null);
    const ended = applySetResult(before, 0, "home");

    expect(applySetResult(ended, 0, null)).toEqual({
      ...before,
      result: null,
      sets: [
        { ...at(12, 8), result: null },
        { ...empty, result: null },
      ],
    });
  });

  it("goes back to the score's result when the score decides the set", () => {
    const game = gameOf(
      [at(25, 8, { result: by("away", "set") })],
      3,
      by("draw", "manual"),
    );

    const next = applySetResult(game, 0, null);

    expect(winners(next)).toEqual(["home:score"]);
    expect(next.result).toEqual(by("draw", "manual"));
  });

  it("clears a chosen match result when its set reopens, and keeps the other sets", () => {
    const game = gameOf(
      [
        at(12, 8, { result: by("home", "match") }),
        at(3, 9, { result: by("away", "match") }),
      ],
      3,
      by("draw", "manual"),
    );

    const next = applySetResult(game, 0, null);

    expect(winners(next)).toEqual([null, "away:set"]);
    expect(next.result).toBeNull();
  });

  it("changes nothing when undoing a set that was not ended by hand", () => {
    const game = gameOf([at(12, 8)], 3, by("draw", "manual"));

    expect(applySetResult(game, 0, null)).toBe(game);
  });

  it("brings back the stored result of a set without a target score", () => {
    const stored = at(12, 8, {
      targetScore: undefined,
      result: by("home", "score"),
    });

    const chosen = applySetResult(gameOf([stored]), 0, "away");
    expect(chosen.sets[0]!.result).toEqual({
      winner: "away",
      endedBy: "set",
      replaced: "home",
    });
    expect(applySetResult(chosen, 0, null).sets[0]!.result).toEqual(
      by("home", "score"),
    );
  });
});

describe("opening a set of a match ended by hand", () => {
  const handEnded = gameOf(
    [
      at(25, 23),
      at(12, 8, { result: by("home", "match") }),
      at(9, 11, { result: by("home", "set") }),
    ],
    5,
    by("home", "manual"),
  );
  const withSet = (setIndex: number, change: Partial<TestSet>) => ({
    ...handEnded,
    sets: handEnded.sets.with(setIndex, {
      ...handEnded.sets[setIndex]!,
      ...change,
    }),
  });

  it("opens the match with a raised target and leaves its other sets over", () => {
    const opened = applyTargetScore(handEnded, 0, 30);

    expect(opened.result).toBeNull();
    expect(winners(opened).slice(1)).toEqual(["home:set", "home:set"]);
  });

  it("leaves the match over when the set is still over", () => {
    const changed = withSet(0, { targetScore: 20 });

    expect(openMatchWithSet(handEnded, changed, 0)).toBe(changed);
  });

  it.each([
    ["ended with the match", { result: by("home", "match") }],
    ["was ended by hand", { result: by("home", "set") }],
    [
      "was given to the other side by hand",
      { entries: ralliesTo(25, 20), result: by("away", "set") },
    ],
  ])("opens a set that %s when its target is raised", (_name, set) => {
    const before = withSet(2, set);

    const opened = applyTargetScore(before, 2, 30);

    expect(opened.result).toBeNull();
    expect(opened.sets[2]!.result).toBeNull();
    expect(opened.sets[1]!.result).toEqual(by("home", "set"));
  });

  it.each([
    ["the target is lowered", { targetScore: 25 }, 21],
    ["the target stays", { targetScore: 25 }, 25],
    [
      "the score decides the set at the new target",
      { targetScore: 10, entries: ralliesTo(16, 12) },
      15,
    ],
    ["the set has no target yet", { targetScore: undefined }, 30],
  ])(
    "keeps the result of a set ended by hand when %s",
    (_name, set, target) => {
      const before = withSet(1, set);

      const changed = applyTargetScore(before, 1, target);

      expect(changed.sets[1]!.result).toEqual(by("home", "match"));
      expect(changed.result).toEqual(by("home", "manual"));
    },
  );

  it("leaves the match over when the set was already in progress", () => {
    const before = withSet(0, { entries: ralliesTo(3, 2) });
    const changed = withSet(0, { entries: ralliesTo(3, 2), targetScore: 30 });

    expect(openMatchWithSet(before, changed, 0)).toBe(changed);
  });

  it("opens the match when the last rally goes to the other side", () => {
    const entries = ralliesTo(25, 23).with(-1, rallyTo(23, 25));

    expect(
      openMatchWithEntries(handEnded, withSet(0, { entries }), 0).result,
    ).toBeNull();
  });

  it("leaves the match over when a late new rally makes the set go on", () => {
    const entries = [...ralliesTo(25, 23), rallyTo(24, 25)];

    expect(
      openMatchWithEntries(handEnded, withSet(0, { entries }), 0).result,
    ).toEqual(by("home", "manual"));
  });
});

describe("ending and undoing a match", () => {
  const open = gameOf([at(25, 8), at(12, 8), empty]);
  const end = applyMatchResult(open, {
    winner: "draw",
    sets: [{ setIndex: 1, winner: "away" }],
  });

  it("ends the listed sets with the match and stores the chosen result", () => {
    expect(winners(end)).toEqual(["home:score", "away:match", null]);
    expect(end.result).toEqual(by("draw", "manual"));
  });

  it("undoes back to the state before, reopening only the sets it ended", () => {
    expect(applyMatchResult(end, null)).toEqual({
      ...open,
      result: null,
      sets: open.sets.map((set, i) => ({
        ...set,
        result: i === 0 ? by("home", "score") : null,
      })),
    });
  });

  it("leaves a set ended on its own as it is when the match is undone", () => {
    const game = gameOf(
      [at(12, 8, { result: by("away", "set") })],
      3,
      by("away", "manual"),
    );

    expect(winners(applyMatchResult(game, null))).toEqual(["away:set"]);
  });

  it("does not tie a set that finished before the command to the match", () => {
    const game = applyMatchResult(gameOf([at(25, 20)]), {
      winner: "away",
      sets: [{ setIndex: 0, winner: "away" }],
    });

    expect(winners(game)).toEqual(["away:set"]);
    expect(winners(applyMatchResult(game, null))).toEqual(["away:set"]);
  });

  it("stores a choice over the running result of a match without a set limit", () => {
    const game = gameOf([at(25, 8)], null);

    expect(applyMatchResult(game, { winner: "home", sets: [] }).result).toEqual(
      by("home", "manual"),
    );
  });

  it("changes nothing when a decided match is given the winner it has", () => {
    const game = gameOf([at(25, 8)], 1);

    expect(applyMatchResult(game, { winner: "home", sets: [] })).toBe(game);
  });
});

describe("what a command was opened with", () => {
  const game = gameOf([at(12, 8), at(3, 9)]);

  it("matches the game it was read from", () => {
    expect(isExpectedSetResult(game, 0, setResultExpectation(game, 0))).toBe(
      true,
    );
    expect(isExpectedMatchResult(game, matchResultExpectation(game))).toBe(
      true,
    );
  });

  it("differs once another device chose a result", () => {
    const changed = applyMatchResult(game, {
      winner: "draw",
      sets: [{ setIndex: 1, winner: "away" }],
    });

    expect(isExpectedSetResult(changed, 0, setResultExpectation(game, 0))).toBe(
      false,
    );
    expect(isExpectedMatchResult(changed, matchResultExpectation(game))).toBe(
      false,
    );
  });

  it("differs once one set was given a result and the match was not", () => {
    const changed = applySetResult(game, 0, "away");

    expect(isExpectedSetResult(changed, 0, setResultExpectation(game, 0))).toBe(
      false,
    );
  });

  it("differs once another set has started", () => {
    const changed = gameOf([...game.sets, at(1, 0)]);

    expect(isExpectedMatchResult(changed, matchResultExpectation(game))).toBe(
      false,
    );
  });
});

describe("adding a set", () => {
  it("asks only about a result or a format the request did not see", () => {
    const decided = gameOf([at(25, 8), at(25, 9)]);
    const seen = newSetConfirmation(decided);

    expect(isNewSetConfirmed(decided, seen)).toBe(true);
    expect(isNewSetConfirmed(decided, undefined)).toBe(false);
    expect(isNewSetConfirmed(gameOf([at(12, 8)]), undefined)).toBe(true);
  });

  it("refuses a confirmed set count that is out of date", () => {
    const full = gameOf([at(12, 8)], 1);

    expect(isNewSetConfirmed(full, newSetConfirmation(full))).toBe(true);
    expect(isNewSetConfirmed(full, { maxSets: 3, result: null })).toBe(false);
  });

  it("removes the set limit once the added set exceeds the format", () => {
    const next = prepareGameForNewSet(gameOf([at(12, 8)], 1));

    expect(next.info.format.maxSets).toBeNull();
  });

  it("clears a chosen match result and keeps its sets as ended", () => {
    const game = gameOf(
      [at(12, 8, { result: by("home", "match") })],
      3,
      by("draw", "manual"),
    );

    const next = prepareGameForNewSet(game);

    expect(next.result).toBeNull();
    expect(winners(next)).toEqual(["home:set"]);
  });
});
