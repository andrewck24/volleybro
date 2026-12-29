import { setCountOf, setsToWin } from "./playing-format";
import { getPreviousRally } from "./rallies";
import {
  EntryType,
  type DerivableEntry,
  type MatchResult,
  type MatchWinner,
  type SetResult,
  type SetWinner,
} from "./types";

export const isManuallyEnded = (
  result: {
    endedBy: SetResult["endedBy"] | MatchResult["endedBy"];
  } | null = null,
): boolean => result !== null && result.endedBy !== "score";

export const isSameResult = (
  a: SetResult | MatchResult | null | undefined,
  b: SetResult | MatchResult | null | undefined,
): boolean => a?.winner === b?.winner && a?.endedBy === b?.endedBy;

type Score = { home: number; away: number };

type ScoredSet = {
  lastScore: Score | null;
  targetScore?: number;
  result?: SetResult | null;
};

type JudgedSet = {
  result?: SetResult | null;
  targetScore?: number;
  entries?: readonly DerivableEntry[];
};

const lastScoreOf = (
  entries: readonly DerivableEntry[] | undefined,
): Score | null => {
  const rally = getPreviousRally(entries, entries?.length ?? 0);
  return rally ? { home: rally.home.score, away: rally.away.score } : null;
};

export const toScoredSet = ({
  entries,
  targetScore,
  result,
}: JudgedSet): ScoredSet => ({
  lastScore: lastScoreOf(entries),
  targetScore,
  result,
});

const WINNING_LEAD = 2;

function winnerAt(
  { home, away }: Score,
  targetScore: number,
): SetWinner | null {
  const isDecided =
    Math.max(home, away) >= targetScore &&
    Math.abs(home - away) >= WINNING_LEAD;
  if (!isDecided) return null;
  return home > away ? "home" : "away";
}

export function deriveScoreBasedSetResult({
  lastScore,
  targetScore,
  result,
}: ScoredSet): SetResult | null {
  if (targetScore === undefined) {
    if (!result) return null;
    if (!isManuallyEnded(result)) return result;
    return result.replaced
      ? { winner: result.replaced, endedBy: "score" }
      : null;
  }
  if (!lastScore) return null;

  const winner = winnerAt(lastScore, targetScore);
  return winner ? { winner, endedBy: "score" } : null;
}

const judgeSet = (set: ScoredSet): SetResult | null =>
  isManuallyEnded(set.result) ? set.result! : deriveScoreBasedSetResult(set);

const isSetCounted = (
  set: ScoredSet,
  result: SetResult | null = judgeSet(set),
): boolean => set.lastScore !== null || result !== null;

const tallySets = (results: readonly (SetResult | null)[]) => ({
  home: results.filter((result) => result?.winner === "home").length,
  away: results.filter((result) => result?.winner === "away").length,
});

export const deriveSetsWon = (sets: readonly JudgedSet[]) =>
  tallySets(sets.map((set) => judgeSet(toScoredSet(set))));
export const leaderOf = ({ home, away }: Score): MatchWinner =>
  home > away ? "home" : away > home ? "away" : "draw";

function deriveMatchResultFromSetResults(
  setCount: number | null,
  sets: readonly ScoredSet[],
  results: readonly (SetResult | null)[],
): MatchResult | null {
  const counted = sets.flatMap((set, i) =>
    isSetCounted(set, results[i]) ? [i] : [],
  );
  if (counted.length === 0 || counted.some((i) => !results[i])) return null;

  const won = tallySets(results);
  if (setCount !== null && Math.max(won.home, won.away) < setsToWin(setCount))
    return null;
  return { winner: leaderOf(won), endedBy: "score" };
}

export const isMatchOver = (
  setCount: number | null,
  result: MatchResult | null | undefined,
): boolean => isManuallyEnded(result) || (setCount !== null && !!result);

type ScoredGame = {
  setCount: number | null | undefined;
  result?: MatchResult | null;
  sets: readonly ScoredSet[];
};

export type GameResults = {
  sets: (SetResult | null)[];
  result: MatchResult | null;
};

function judgeGame({ setCount, result, sets }: ScoredGame): GameResults {
  const results = sets.map(judgeSet);
  return {
    sets: results,
    result: isManuallyEnded(result)
      ? result!
      : deriveMatchResultFromSetResults(setCountOf(setCount), sets, results),
  };
}

export const hasRallies = ({
  entries,
}: {
  entries: readonly { type?: EntryType }[];
}): boolean => entries.some(({ type }) => type === EntryType.RALLY);

export const isSetEndedEarly = (set: ScoredSet): boolean =>
  isManuallyEnded(set.result) && deriveScoreBasedSetResult(set) === null;

export const isMatchEndedEarly = ({
  setCount,
  result,
  sets,
}: ScoredGame): boolean =>
  !!result &&
  (sets.some(isSetEndedEarly) ||
    (isManuallyEnded(result) &&
      deriveMatchResultFromSetResults(
        setCountOf(setCount),
        sets,
        sets.map(deriveScoreBasedSetResult),
      ) === null));

type JudgedGame = {
  result?: MatchResult | null;
  info: { scoring: { setCount?: number | null } };
  sets: readonly JudgedSet[];
};

const toScoredGame = ({ result, info, sets }: JudgedGame): ScoredGame => ({
  setCount: info.scoring.setCount,
  result,
  sets: sets.map(toScoredSet),
});

export const deriveGameResults = (game: JudgedGame): GameResults =>
  judgeGame(toScoredGame(game));

export type SetPhase = { isSetInProgress: boolean; isSetPoint: boolean };

export function deriveSetPhase(
  set: JudgedSet | undefined,
  entryIndex: number,
): SetPhase {
  if (!set) return { isSetInProgress: false, isSetPoint: false };

  const { targetScore } = set;
  const isAtEnd = entryIndex >= (set.entries?.length ?? 0);
  if (isAtEnd && isManuallyEnded(set.result))
    return { isSetInProgress: false, isSetPoint: false };
  if (targetScore === undefined)
    return {
      isSetInProgress: (set.result ?? null) === null || !isAtEnd,
      isSetPoint: false,
    };

  const rally = getPreviousRally(set.entries, entryIndex);
  if (!rally) return { isSetInProgress: true, isSetPoint: false };

  const score = { home: rally.home.score, away: rally.away.score };
  if (winnerAt(score, targetScore))
    return { isSetInProgress: false, isSetPoint: false };

  const isSetPoint =
    winnerAt({ ...score, home: score.home + 1 }, targetScore) !== null ||
    winnerAt({ ...score, away: score.away + 1 }, targetScore) !== null;
  return { isSetInProgress: true, isSetPoint };
}
export function deriveResultChanges(
  game: JudgedGame,
  writtenSetIndex: number,
): { results: GameResults; sets: number[] } | null {
  if (game.sets[writtenSetIndex]?.targetScore === undefined) return null;

  const results = deriveGameResults(game);
  const sets = game.sets.flatMap(({ result }, setIndex) =>
    isSameResult(results.sets[setIndex], result) ? [] : [setIndex],
  );
  const isMatchSaved = isSameResult(results.result, game.result);

  return sets.length === 0 && isMatchSaved ? null : { results, sets };
}
