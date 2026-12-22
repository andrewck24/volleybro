"use client";
import { SetOptionsPanel } from "@/components/game/set-options/panel";
import { LineupCourt } from "@/components/team/lineup/court";
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGame } from "@/hooks/use-data";
import { getSetLineup } from "@/lib/features/game/helpers";
import { lineupActions } from "@/lib/features/team/lineup-slice";
import { useAppDispatch } from "@/lib/redux/hooks";

export const useLoadSetLineup = (gameId: string) => {
  const dispatch = useAppDispatch();
  const { game } = useGame(gameId);

  return (setIndex: number) => {
    const lineup = getSetLineup(game, setIndex);
    dispatch(lineupActions.initialize(lineup ? [lineup] : []));
  };
};

export const SetOptions = ({
  gameId,
  setIndex,
  isNewSet,
}: {
  gameId: string;
  setIndex: number;
  isNewSet: boolean;
}) => {
  const { game } = useGame(gameId);

  return (
    <DialogContent size="lg">
      <DialogHeader>
        <DialogTitle>第 {setIndex + 1} 局設定</DialogTitle>
        <DialogDescription srOnly>
          設定第 {setIndex + 1} 局的陣容
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <LineupCourt players={game?.teams.home.players ?? []} />
        <SetOptionsPanel
          gameId={gameId}
          setIndex={setIndex}
          isNewSet={isNewSet}
        />
      </DialogBody>
    </DialogContent>
  );
};
