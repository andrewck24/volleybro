import { EntryType } from "@/entities/game";
import type { GameView } from "@/lib/features/game/types";
import { byScore } from "./results";

export const lastRally = {
  type: EntryType.RALLY as const,
  id: "e1",
  seq: 0,
  win: true,
  home: { score: 25, type: 2, num: 0 },
  away: { score: 20, type: 2, num: 0 },
};

export const gameWithSet = (win: boolean | null): GameView =>
  ({
    id: "game-1",
    sets: [{ result: byScore(win), entries: [lastRally] }],
  }) as never;
