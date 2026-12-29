import { EntryType } from "@/entities/game";
import type { GameView } from "@/lib/features/game/types";
import { rallyWonBy } from "./rallies";
import { byScore } from "./results";

export const lastRally = {
  type: EntryType.RALLY as const,
  id: "e1",
  seq: 0,
  ...rallyWonBy("home"),
};

export const gameWithSet = (win: boolean | null): GameView =>
  ({
    id: "game-1",
    sets: [{ result: byScore(win), entries: [lastRally] }],
  }) as never;
