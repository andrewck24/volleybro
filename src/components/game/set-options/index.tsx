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
import type { GameView } from "@/lib/features/game/types";
import { lineupActions } from "@/lib/features/team/lineup-slice";
import { useAppDispatch } from "@/lib/redux/hooks";
import { useEffect, useRef } from "react";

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
      <SetLineupLoader game={game} setIndex={setIndex} />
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

const SetLineupLoader = ({
  game,
  setIndex,
}: {
  game: GameView | undefined;
  setIndex: number;
}) => {
  const dispatch = useAppDispatch();
  const loadedSetIndex = useRef<number>(undefined);

  useEffect(() => {
    if (loadedSetIndex.current === setIndex) return;
    const lineup = getSetLineup(game, setIndex);
    if (!lineup) return;
    dispatch(lineupActions.initialize([lineup]));
    loadedSetIndex.current = setIndex;
  }, [game, setIndex, dispatch]);

  return null;
};
