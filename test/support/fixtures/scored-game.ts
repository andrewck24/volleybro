import type { SetResult } from "@/entities/game";
import { createLineupGame } from "./lineup-game";
import { ralliesTo } from "./rallies";
import { byScore } from "./results";

export const base = createLineupGame();

export const createScoredSet = (
  home: number,
  away: number,
  { targetScore = 25, win = null as boolean | null } = {},
) => ({
  ...base.sets[0]!,
  targetScore,
  result: byScore(win) as SetResult | null,
  entries: ralliesTo(home, away),
});

export const createScoredGame = (
  ...sets: ReturnType<typeof createScoredSet>[]
) => ({
  ...base,
  sets,
});

export type ScoredGame = ReturnType<typeof createScoredGame>;
