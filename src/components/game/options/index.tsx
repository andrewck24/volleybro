"use client";
import {
  MatchSettings,
  SetSettings,
  SettingsSection,
} from "@/components/game/settings";
import { SettingsTabs } from "@/components/game/settings/settings-tabs";
import { SavedStatus } from "@/components/game/settings/setting-row";
import { Stats } from "@/components/game/stats";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGame } from "@/hooks/use-data";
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
          <DialogTitle>數據</DialogTitle>
          <DialogDescription srOnly>各局與全場的得分與失誤</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Stats
            gameId={gameId}
            initialSetIndex={setIndex}
            className="px-0 text-center"
          />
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
      <SettingsTabs onClickCapture={() => setIsSaved(false)}>
        <SettingsSection title="本局設定">
          <SetSettings
            gameId={gameId}
            setIndex={setIndex}
            onSaved={onSaved}
            showSummary
          />
        </SettingsSection>
        {game && <MatchSettings game={game} onSaved={onSaved} />}
      </SettingsTabs>
    </>
  );
};
