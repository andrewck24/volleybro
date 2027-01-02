import type { GameSummaryView } from "@/lib/features/game/types";
import { createGame } from "@test/support/fixtures/entities";

export function createGameSummary(
  overrides?: Partial<GameSummaryView>,
): GameSummaryView {
  return {
    id: "game-1",
    isEarly: false,
    result: { winner: "home", endedBy: "manual" },
    info: createGame().info,
    teams: {
      home: { id: "team-1", name: "home", sets: 1, scores: [12] },
      away: { id: "team-2", name: "away", sets: 1, scores: [8] },
    },
    ...overrides,
  };
}
