import { readResult, type MatchResult, type SetResult } from "@/entities/game";
import type { GameSummaryView, GameView } from "@/lib/features/game/types";

export const readGameSummary = (summary: GameSummaryView): GameSummaryView => ({
  ...summary,
  result: readResult<MatchResult>(summary),
});

export const readGame = (game: GameView): GameView => ({
  ...game,
  result: readResult<MatchResult>(game),
  sets: game.sets.map((set) => ({
    ...set,
    result: readResult<SetResult>(set),
  })),
});
