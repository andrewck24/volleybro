import type { SetResult } from "@/entities/game";
import { createRecordedRally } from "./entries";
import { createLineupGame } from "./lineup-game";
import { byScore } from "./results";

export const base = createLineupGame();

export const rally = (home: number, away: number, id = "e1", seq = 0) =>
  createRecordedRally({
    id,
    seq,
    win: home > away,
    home: { ...createRecordedRally().home, score: home },
    away: { ...createRecordedRally().away, score: away },
  });

export const createScoredSet = (
  home: number,
  away: number,
  { targetScore = 25, win = null as boolean | null } = {},
) => ({
  ...base.sets[0]!,
  targetScore,
  result: byScore(win) as SetResult | null,
  entries: [rally(home, away)],
});

export const createScoredGame = (
  ...sets: ReturnType<typeof createScoredSet>[]
) => ({
  ...base,
  sets,
});

export type ScoredGame = ReturnType<typeof createScoredGame>;
