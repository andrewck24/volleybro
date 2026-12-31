"use client";
import { SetOptionsPanel } from "@/components/game/set-options/panel";
import { SavedStatus } from "@/components/game/settings/setting-row";
import { LineupCourt } from "@/components/team/lineup/court";
import {
  DialogBody,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGame } from "@/hooks/use-data";
import type { SavedHandler } from "@/hooks/use-reported-save";
import { useState } from "react";

export const SetOptions = ({
  gameId,
  setIndex,
  isNewSet,
}: {
  gameId: string;
  setIndex: number;
  isNewSet: boolean;
}) => {
  return (
    <DialogContent size="lg">
      <SetOptionsSheet
        gameId={gameId}
        setIndex={setIndex}
        isNewSet={isNewSet}
      />
    </DialogContent>
  );
};

export const SetOptionsSheet = ({
  gameId,
  setIndex,
  isNewSet,
  onTargetSaved,
  isSaving = false,
  onSavingChange,
}: {
  gameId: string;
  setIndex: number;
  isNewSet: boolean;
  onTargetSaved?: SavedHandler;
  isSaving?: boolean;
  onSavingChange?: (isSaving: boolean) => void;
}) => {
  const { game } = useGame(gameId);
  const [isSaved, setIsSaved] = useState(false);

  const handleTargetSaved: SavedHandler = (change) => {
    const outcome = onTargetSaved?.(change);
    if (outcome !== "leaving") setIsSaved(true);
    return outcome;
  };

  return (
    <>
      <DialogHeader
        leading={<DialogCloseButton disabled={isSaving} />}
        trailing={<SavedStatus isSaved={isSaved} />}
      >
        <DialogTitle>第 {setIndex + 1} 局設定</DialogTitle>
        <DialogDescription srOnly>
          設定第 {setIndex + 1} 局的陣容
        </DialogDescription>
      </DialogHeader>
      <DialogBody onClickCapture={() => setIsSaved(false)}>
        <LineupCourt players={game?.teams.home.players ?? []} />
        <SetOptionsPanel
          gameId={gameId}
          setIndex={setIndex}
          isNewSet={isNewSet}
          onSaved={handleTargetSaved}
          onSavingChange={onSavingChange}
        />
      </DialogBody>
    </>
  );
};
