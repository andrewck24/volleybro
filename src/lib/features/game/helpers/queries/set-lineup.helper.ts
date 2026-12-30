import type { SetLineup } from "@/entities/game";
import type { GameView } from "@/lib/features/game/types";
import type { LineupView } from "@/lib/features/team/types";

export const getSetLineup = (
  game: GameView | undefined,
  setIndex: number,
): SetLineup | undefined =>
  game?.sets[setIndex]?.startingLineups.home ??
  game?.sets[setIndex - 1]?.startingLineups.home ??
  game?.teams.home.lineup;

export const toLineupDraft = (lineup: SetLineup): LineupView => {
  const toDraft = ({
    gamePlayerId,
    ...rest
  }: SetLineup["starting"][number]) => ({ ...rest, id: gamePlayerId });
  return {
    options: lineup.options,
    starting: lineup.starting.map(toDraft),
    liberos: lineup.liberos.map(toDraft),
    substitutes: lineup.substitutes.map(toDraft),
  };
};

export const fromLineupDraft = (draft: LineupView): SetLineup => {
  const fromDraft = ({ id, position }: LineupView["starting"][number]) => ({
    gamePlayerId: id,
    position,
  });
  return {
    options: draft.options,
    starting: draft.starting.map(fromDraft),
    liberos: draft.liberos.map(fromDraft),
    substitutes: draft.substitutes.map(fromDraft),
  };
};
