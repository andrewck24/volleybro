import { useGame } from "@/hooks/use-data";
import { getSetLineup, toLineupDraft } from "@/lib/features/game/helpers";
import { lineupActions } from "@/lib/features/team/lineup-slice";
import { useAppDispatch } from "@/lib/redux/hooks";

export const useLoadSetLineup = (gameId: string) => {
  const dispatch = useAppDispatch();
  const { game } = useGame(gameId);

  return (setIndex: number) => {
    const lineup = getSetLineup(game, setIndex);
    dispatch(lineupActions.initialize(lineup ? [toLineupDraft(lineup)] : []));
  };
};
