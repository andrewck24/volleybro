"use client";
import { GameOptionsOverview } from "@/components/game/options/overview";
import { GameSettings } from "@/components/game/settings";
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
      <DialogContent
        size="lg"
        onCloseAutoFocus={() => openers.stats.current?.focus()}
      >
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
      <DialogContent
        size="lg"
        onCloseAutoFocus={() => openers.settings.current?.focus()}
      >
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
  const [isSaved, setIsSaved] = useState(false);

  return (
    <>
      <DialogHeader trailing={<SavedStatus isSaved={isSaved} />}>
        <DialogTitle>賽事資訊與設定</DialogTitle>
        <DialogDescription srOnly>這場比賽的設定</DialogDescription>
      </DialogHeader>
      <DialogBody onClickCapture={() => setIsSaved(false)}>
        <GameSettings
          gameId={gameId}
          setIndex={setIndex}
          onSaved={() => setIsSaved(true)}
        />
      </DialogBody>
    </>
  );
};
