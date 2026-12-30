import {
  deriveGameResults,
  hasRallies,
  isManuallyEnded,
  isMatchOver,
  isSameResult,
  deriveScoreBasedSetResult,
  toScoredSet,
} from "./results";
import { changesKnownWinner } from "./entries";
import type { MatchResult, MatchWinner, SetResult, TeamSide } from "./types";

type CommandSet = {
  result?: SetResult | null;
  targetScore?: number;
  entries?: Parameters<typeof toScoredSet>[0]["entries"];
};

type CommandGame = {
  result?: MatchResult | null;
  info: { format: { maxSets: number | null } };
  sets: readonly CommandSet[];
};

export type SetResultRequest = TeamSide | null;

export type SetResultExpectation = {
  set: SetResult | null;
  match: MatchResult | null;
};

export type MatchResultRequest = {
  winner: MatchWinner;
  sets: { setIndex: number; winner: TeamSide }[];
} | null;

export type MatchResultExpectation = {
  sets: (SetResult | null)[];
  match: MatchResult | null;
};

export type SetResultCommand = {
  expected: SetResultExpectation;
  requested: SetResultRequest;
};

export type MatchResultCommand = {
  expected: MatchResultExpectation;
  requested: MatchResultRequest;
};

const getManualMatchResult = (result: MatchResult | null | undefined) =>
  result && isManuallyEnded(result) ? result : null;

export const withDerivedResults = <G extends CommandGame>(game: G): G => {
  const { sets, result } = deriveGameResults(game);
  return {
    ...game,
    result,
    sets: game.sets.map((set, i) => ({ ...set, result: sets[i]! })),
  };
};

const withSet = <G extends CommandGame>(
  game: G,
  setIndex: number,
  set: CommandSet,
): G => ({
  ...game,
  sets: game.sets.map((s, i) => (i === setIndex ? set : s)),
});

function createManualSetResult(
  set: CommandSet,
  winner: TeamSide,
  current: SetResult | null,
): SetResult {
  const replaced =
    set.targetScore === undefined
      ? deriveScoreBasedSetResult(toScoredSet(set))?.winner
      : undefined;
  return {
    winner,
    endedBy: current?.endedBy === "match" ? "match" : "set",
    ...(replaced && { replaced }),
  };
}

const restoreScoreBasedSetResult = <S extends CommandSet>(set: S): S => ({
  ...set,
  result: deriveScoreBasedSetResult(toScoredSet(set)),
});

const reopenMatch = <G extends CommandGame>(game: G): G => ({
  ...game,
  result: null,
  sets: game.sets.map((set) =>
    set.result?.endedBy === "match"
      ? { ...set, result: { ...set.result, endedBy: "set" as const } }
      : set,
  ),
});

export function openMatchWithSet<G extends CommandGame>(
  before: CommandGame,
  after: G,
  setIndex: number,
): G {
  if (!isManuallyEnded(after.result)) return after;
  const isOverBefore = !!deriveGameResults(before).sets[setIndex];
  const isOverAfter = !!deriveGameResults(after).sets[setIndex];
  return isOverBefore && !isOverAfter ? reopenMatch(after) : after;
}

export function applyTargetScore<G extends CommandGame>(
  game: G,
  setIndex: number,
  targetScore: number,
): G {
  const set = game.sets[setIndex]!;
  const changed = { ...set, targetScore };
  const isRaised =
    set.targetScore !== undefined && targetScore > set.targetScore;
  const isOpened =
    isRaised && deriveScoreBasedSetResult(toScoredSet(changed)) === null;

  return openMatchWithSet(
    game,
    withSet(game, setIndex, isOpened ? { ...changed, result: null } : changed),
    setIndex,
  );
}

export const openMatchWithEntries = <
  G extends CommandGame & {
    sets: readonly { entries: Parameters<typeof changesKnownWinner>[0] }[];
  },
>(
  before: G,
  after: G,
  setIndex: number,
): G =>
  changesKnownWinner(
    before.sets[setIndex]!.entries,
    after.sets[setIndex]!.entries,
  )
    ? openMatchWithSet(before, after, setIndex)
    : after;

export function applySetResult<G extends CommandGame>(
  game: G,
  setIndex: number,
  requested: SetResultRequest,
): G {
  const set = game.sets[setIndex]!;
  const current = deriveGameResults(game).sets[setIndex] ?? null;

  if (requested !== null) {
    if (current?.winner === requested) return game;
    return withDerivedResults(
      withSet(game, setIndex, {
        ...set,
        result: createManualSetResult(set, requested, current),
      }),
    );
  }

  if (!isManuallyEnded(current)) return game;
  const undone = withSet(game, setIndex, restoreScoreBasedSetResult(set));
  return withDerivedResults(openMatchWithSet(game, undone, setIndex));
}

export const unfinishedSetIndexes = (game: CommandGame): number[] => {
  const { sets } = deriveGameResults(game);
  return game.sets.flatMap(({ entries }, i) =>
    !sets[i] && hasRallies({ entries: entries ?? [] }) ? [i] : [],
  );
};

export function applyMatchResult<G extends CommandGame>(
  game: G,
  requested: MatchResultRequest,
): G {
  if (requested === null) {
    const isUndoable =
      isManuallyEnded(game.result) ||
      game.sets.some((set) => set.result?.endedBy === "match");
    if (!isUndoable) return game;
    return withDerivedResults({
      ...game,
      result: null,
      sets: game.sets.map((set) =>
        set.result?.endedBy === "match" ? restoreScoreBasedSetResult(set) : set,
      ),
    });
  }

  const current = deriveGameResults(game);
  let next = game;
  for (const { setIndex, winner } of requested.sets) {
    const set = game.sets[setIndex];
    const result = current.sets[setIndex] ?? null;
    if (!set || result?.winner === winner) continue;
    const chosen = createManualSetResult(set, winner, result);
    next = withSet(next, setIndex, {
      ...set,
      result: result ? chosen : { ...chosen, endedBy: "match" },
    });
  }

  const { maxSets } = game.info.format;
  const isMatchKept =
    isMatchOver(maxSets, current.result) &&
    current.result?.winner === requested.winner;
  if (isMatchKept) return next === game ? game : withDerivedResults(next);

  return withDerivedResults({
    ...next,
    result: { winner: requested.winner, endedBy: "manual" },
  });
}

export function isExpectedSetResult(
  game: CommandGame,
  setIndex: number,
  expected: SetResultExpectation,
): boolean {
  const current = deriveGameResults(game);
  return (
    isSameResult(current.sets[setIndex], expected.set) &&
    isSameResult(
      getManualMatchResult(current.result),
      getManualMatchResult(expected.match),
    )
  );
}

export function isExpectedMatchResult(
  game: CommandGame,
  expected: MatchResultExpectation,
): boolean {
  const current = deriveGameResults(game);
  return (
    isSameResult(current.result, expected.match) &&
    current.sets.length === expected.sets.length &&
    current.sets.every((set, i) => isSameResult(set, expected.sets[i]))
  );
}

export const setResultExpectation = (
  game: CommandGame,
  setIndex: number,
): SetResultExpectation => {
  const { sets, result } = deriveGameResults(game);
  return { set: sets[setIndex] ?? null, match: result };
};

export const matchResultExpectation = (
  game: CommandGame,
): MatchResultExpectation => {
  const { sets, result } = deriveGameResults(game);
  return { sets, match: result };
};

export type NewSetConfirmation = {
  maxSets: number | null;
  result: MatchResult | null;
};

export const newSetConfirmation = (game: CommandGame): NewSetConfirmation => {
  const { result } = deriveGameResults(game);
  const { maxSets } = game.info.format;
  return { maxSets, result: isMatchOver(maxSets, result) ? result : null };
};

export const hasReachedSetLimit = (game: CommandGame): boolean => {
  const { maxSets } = game.info.format;
  return maxSets !== null && game.sets.length >= maxSets;
};

export function isNewSetConfirmed(
  game: CommandGame,
  confirmed: NewSetConfirmation | undefined,
): boolean {
  const current = newSetConfirmation(game);
  if (current.result && !isSameResult(current.result, confirmed?.result))
    return false;
  return !hasReachedSetLimit(game) || confirmed?.maxSets === current.maxSets;
}

export function prepareGameForNewSet<G extends CommandGame>(game: G): G {
  const isHandResult = isManuallyEnded(game.result);
  if (!isHandResult && !hasReachedSetLimit(game)) return game;

  return withDerivedResults({
    ...reopenMatch(game),
    info: hasReachedSetLimit(game)
      ? { ...game.info, format: { ...game.info.format, maxSets: null } }
      : game.info,
  });
}
