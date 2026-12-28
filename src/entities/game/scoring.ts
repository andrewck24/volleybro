import { ValidationError, CommonReason, GameReason } from "@/entities/errors";
import {
  EntryType,
  type DerivableEntry,
  type DerivableRally,
  type MatchScoring,
} from "./types";

export const isRally = (
  entry: DerivableEntry | undefined,
): entry is DerivableEntry & DerivableRally =>
  entry?.type === EntryType.RALLY &&
  entry.home !== undefined &&
  entry.away !== undefined &&
  entry.win !== undefined;

export function getPreviousRally(
  entries: readonly DerivableEntry[] | undefined,
  entryIndex: number,
): DerivableRally | null {
  if (!entries || entryIndex <= 0) return null;

  for (let i = entryIndex - 1; i >= 0; i--) {
    const entry = entries[i];
    if (isRally(entry))
      return { win: entry.win, home: entry.home, away: entry.away };
  }

  return null;
}

export function isHomeServingAtEntry(
  set:
    | {
        options: { serve: "home" | "away" };
        entries?: readonly DerivableEntry[];
      }
    | undefined,
  entryIndex: number,
): boolean {
  const previousRally = getPreviousRally(set?.entries, entryIndex);
  if (previousRally) return previousRally.win;
  return set ? set.options.serve === "home" : true;
}

export const MIN_TARGET_SCORE = 1;
export const MAX_TARGET_SCORE = 99;

export const NEW_MATCH_SCORING = {
  setCount: 3,
  targetScore: 25,
  decidingSetPoints: 15,
} as const satisfies MatchScoring;

export type RequestedScoring = Required<MatchScoring>;

export const newSetTargetScore = (
  scoring: MatchScoring,
  setIndex: number,
): number =>
  scoring.setCount !== null &&
  scoring.setCount > 1 &&
  setIndex === scoring.setCount - 1
    ? scoring.decidingSetPoints
    : (scoring.targetScore ?? NEW_MATCH_SCORING.targetScore);
export const DEFAULT_SET_COUNT = 3;

export const setCountOf = (setCount: number | null | undefined) =>
  setCount === undefined ? DEFAULT_SET_COUNT : setCount;

export const setsToWin = (setCount: number): number =>
  Math.floor(setCount / 2) + 1;
export function assertSetCanBeAdded(
  game: { sets: readonly unknown[] },
  setIndex: number,
) {
  if (game.sets.length !== setIndex)
    throw new ValidationError(
      CommonReason.INVALID_INPUT,
      "A set can only be added after the game's last set",
    );
}

export const isSetCountBelowStarted = (
  setCount: number | null,
  startedSets: number,
): boolean => setCount !== null && setCount < startedSets;

export function assertSetCountAllowed(
  setCount: number | null,
  startedSets: number,
) {
  if (isSetCountBelowStarted(setCount, startedSets))
    throw new ValidationError(
      GameReason.SET_COUNT_BELOW_STARTED,
      "More sets have started than the format allows",
    );
}
