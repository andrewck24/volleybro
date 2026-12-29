import {
  isPointAction,
  OPPONENT_FAULTS,
  POINT_ACTIONS,
  pointsBeside,
} from "./scoring-actions";
import {
  EntryType,
  type DerivableEntry,
  type Rally,
  type RallySides,
  type ScoringAction,
  type TeamSide,
} from "./types";

export type Score = { home: number; away: number };

const PLAYERLESS_FAULTS: readonly ScoringAction[] = [
  "rotation-fault",
  "penalty",
];

export function isAllowedRally(rally: RallySides): rally is Rally {
  const { home, away } = rally;
  if (!home && !away) return false;
  if (home && !home.gamePlayerId !== PLAYERLESS_FAULTS.includes(home.action))
    return false;
  if (away?.gamePlayerId && PLAYERLESS_FAULTS.includes(away.action))
    return false;
  if (!home) return away?.action !== "block-point";
  if (!away) return true;

  return (
    pointsBeside(home.action).some((point) => point === away.action) ||
    pointsBeside(away.action).some((point) => point === home.action)
  );
}

export const causesWithoutPlayer = (
  loser: TeamSide,
): readonly ScoringAction[] =>
  loser === "away"
    ? OPPONENT_FAULTS
    : [...POINT_ACTIONS, "rotation-fault" as const].filter((action) =>
        isAllowedRally(
          isPointAction(action) ? { away: { action } } : { home: { action } },
        ),
      );

export const winnerOf = ({ home, away }: RallySides): TeamSide => {
  if (isPointAction(home?.action)) return "home";
  if (isPointAction(away?.action)) return "away";
  return away ? "home" : "away";
};

export const isRally = ({ type }: DerivableEntry): boolean =>
  type === EntryType.RALLY;

export function getPreviousRally(
  entries: readonly DerivableEntry[] | undefined,
  entryIndex: number,
): RallySides | null {
  return entries?.slice(0, Math.max(entryIndex, 0)).findLast(isRally) ?? null;
}

export const scoreAfter = (score: Score, winner: TeamSide): Score => ({
  ...score,
  [winner]: score[winner] + 1,
});

export function runningScores(entries: readonly DerivableEntry[]): Score[] {
  let score: Score = { home: 0, away: 0 };
  return entries.map((entry) => {
    if (isRally(entry)) score = scoreAfter(score, winnerOf(entry));
    return score;
  });
}

export const scoreAt = (
  entries: readonly DerivableEntry[] | undefined,
  entryIndex: number,
): Score =>
  runningScores((entries ?? []).slice(0, Math.max(entryIndex, 0))).at(-1) ?? {
    home: 0,
    away: 0,
  };

export function isHomeServingAtEntry(
  set:
    | {
        options: { serve: TeamSide };
        entries?: readonly DerivableEntry[];
      }
    | undefined,
  entryIndex: number,
): boolean {
  const previousRally = getPreviousRally(set?.entries, entryIndex);
  if (previousRally) return winnerOf(previousRally) === "home";
  return set ? set.options.serve === "home" : true;
}
