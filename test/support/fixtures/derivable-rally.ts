import { EntryType, MoveType } from "@/entities/game";

export const createDerivableRally = (
  win: boolean,
  homeScore: number,
  awayScore: number,
  scorerId?: string,
  type: MoveType = MoveType.ATTACK,
) => ({
  type: EntryType.RALLY,
  win,
  home: {
    score: homeScore,
    type,
    ...(scorerId ? { player: { id: scorerId } } : {}),
  },
  away: { score: awayScore, type: MoveType.DEFENSE },
});
