import type { GameView } from "@/lib/features/game/types";

export type TeamNames = { home: string; away: string };

export const getTeamNames = (game: GameView | undefined): TeamNames => ({
  home: game?.teams?.home?.name || "我方",
  away: game?.teams?.away?.name || "對手",
});
