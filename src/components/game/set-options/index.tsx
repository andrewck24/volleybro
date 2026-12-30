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
import { useState } from "react";

export const SetOptions = ({
  gameId,
  setIndex,
  isNewSet,
  replaceOnStart = false,
}: {
  gameId: string;
  setIndex: number;
  isNewSet: boolean;
  replaceOnStart?: boolean;
}) => {
  return (
    <DialogContent size="lg">
      <SetOptionsSheet
        gameId={gameId}
        setIndex={setIndex}
        isNewSet={isNewSet}
        replaceOnStart={replaceOnStart}
      />
    </DialogContent>
  );
};

export const SetOptionsSheet = ({
  gameId,
  setIndex,
  isNewSet,
  replaceOnStart = false,
  isSaving = false,
  onSavingChange,
}: {
  gameId: string;
  setIndex: number;
  isNewSet: boolean;
  replaceOnStart?: boolean;
  isSaving?: boolean;
  onSavingChange?: (isSaving: boolean) => void;
}) => {
  const { game } = useGame(gameId);
  const [isSaved, setIsSaved] = useState(false);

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
          replaceOnStart={replaceOnStart}
          onSaved={() => setIsSaved(true)}
          onSavingChange={onSavingChange}
        />
      </DialogBody>
    </>
  );
};
