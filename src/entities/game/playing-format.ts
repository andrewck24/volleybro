import { ValidationError, CommonReason, GameReason } from "@/entities/errors";
import type { PlayingFormat } from "./types";

export const MIN_TARGET_SCORE = 1;
export const MAX_TARGET_SCORE = 99;

export const NEW_PLAYING_FORMAT = {
  maxSets: 3,
  targetScore: 25,
  decidingSetTargetScore: 15,
} as const satisfies PlayingFormat;

export type RequestedPlayingFormat = Required<PlayingFormat>;

export const newSetTargetScore = (
  format: PlayingFormat,
  setIndex: number,
): number =>
  format.maxSets !== null &&
  format.maxSets > 1 &&
  setIndex === format.maxSets - 1
    ? format.decidingSetTargetScore
    : (format.targetScore ?? NEW_PLAYING_FORMAT.targetScore);

export const setsToWin = (maxSets: number): number =>
  Math.floor(maxSets / 2) + 1;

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

export const isMaxSetsBelowStarted = (
  maxSets: number | null,
  startedSets: number,
): boolean => maxSets !== null && maxSets < startedSets;

export function assertMaxSetsAllowed(
  maxSets: number | null,
  startedSets: number,
) {
  if (isMaxSetsBelowStarted(maxSets, startedSets))
    throw new ValidationError(
      GameReason.MAX_SETS_BELOW_STARTED,
      "More sets have started than the format allows",
    );
}
