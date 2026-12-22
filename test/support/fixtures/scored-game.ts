import { createRecordedRally } from "./entries";
import { createLineupGame } from "./lineup-game";

export const base = createLineupGame();

export const rally = (home: number, away: number, id = "e1", seq = 0) =>
  createRecordedRally({
    id,
    seq,
    win: home > away,
    home: { ...createRecordedRally().home, score: home },
    away: { ...createRecordedRally().away, score: away },
  });

export const setAt = (
  home: number,
  away: number,
  { targetScore = 25, win = null as boolean | null } = {},
) => ({
  ...base.sets[0]!,
  targetScore,
  win,
  entries: [rally(home, away)],
});

export const gameWith = (...sets: ReturnType<typeof setAt>[]) => ({
  ...base,
  sets,
});

export type ScoredGame = ReturnType<typeof gameWith>;
