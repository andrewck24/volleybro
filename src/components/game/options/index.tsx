"use client";
import { GameOptionsOverview } from "@/components/game/options/overview";
import {
  MatchSettings,
  SetSettings,
  SettingsSection,
} from "@/components/game/settings";
import { useGame } from "@/hooks/use-data";
import { SavedStatus } from "@/components/game/settings/setting-row";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useState, type RefObject } from "react";

export type GameSheet = "stats" | "settings";

export type SheetOpeners = Record<
  GameSheet,
  RefObject<HTMLButtonElement | null>
>;

export const GameSheets = ({
  gameId,
  setIndex,
  sheet,
  openers,
  onClose,
}: {
  gameId: string;
  setIndex: number;
  sheet: GameSheet | null;
  openers: SheetOpeners;
  onClose: () => void;
}) => (
  <>
    <Dialog open={sheet === "stats"} onOpenChange={onClose}>
      <DialogContent size="lg" finalFocus={openers.stats}>
        <DialogHeader>
          <DialogTitle>數據總覽</DialogTitle>
          <DialogDescription srOnly>這一局的得分與失誤</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <GameOptionsOverview gameId={gameId} />
        </DialogBody>
      </DialogContent>
    </Dialog>
    <Dialog open={sheet === "settings"} onOpenChange={onClose}>
      <DialogContent size="lg" finalFocus={openers.settings}>
        <SettingsSheet gameId={gameId} setIndex={setIndex} />
      </DialogContent>
    </Dialog>
  </>
);

const SettingsSheet = ({
  gameId,
  setIndex,
}: {
  gameId: string;
  setIndex: number;
}) => {
  const { game } = useGame(gameId);
  const [isSaved, setIsSaved] = useState(false);
  const onSaved = () => setIsSaved(true);

  return (
    <>
      <DialogHeader trailing={<SavedStatus isSaved={isSaved} />}>
        <DialogTitle>比賽設定</DialogTitle>
        <DialogDescription srOnly>這場比賽的設定</DialogDescription>
      </DialogHeader>
      <DialogBody onClickCapture={() => setIsSaved(false)}>
        <SettingsSection title="本局設定">
          <SetSettings
            gameId={gameId}
            setIndex={setIndex}
            onSaved={onSaved}
            showSummary
          />
        </SettingsSection>
        {game && <MatchSettings game={game} onSaved={onSaved} />}
      </DialogBody>
    </>
  );
};
