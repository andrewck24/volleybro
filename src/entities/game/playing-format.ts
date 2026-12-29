import { ValidationError, CommonReason, GameReason } from "@/entities/errors";
import type { PlayingFormat } from "./types";

export const MIN_TARGET_SCORE = 1;
export const MAX_TARGET_SCORE = 99;

export const NEW_PLAYING_FORMAT = {
  setCount: 3,
  targetScore: 25,
  decidingSetPoints: 15,
} as const satisfies PlayingFormat;

export type RequestedPlayingFormat = Required<PlayingFormat>;

export const newSetTargetScore = (
  scoring: PlayingFormat,
  setIndex: number,
): number =>
  scoring.setCount !== null &&
  scoring.setCount > 1 &&
  setIndex === scoring.setCount - 1
    ? scoring.decidingSetPoints
    : (scoring.targetScore ?? NEW_PLAYING_FORMAT.targetScore);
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
