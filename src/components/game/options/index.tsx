"use client";
import { GameOptionsOverview } from "@/components/game/options/overview";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type GameSheet = "stats" | "settings";

export const GameSheets = ({
  gameId,
  sheet,
  onClose,
}: {
  gameId: string;
  sheet: GameSheet | null;
  onClose: () => void;
}) => (
  <>
    <Dialog open={sheet === "stats"} onOpenChange={onClose}>
      <DialogContent size="lg">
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
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>賽事資訊與設定</DialogTitle>
          <DialogDescription srOnly>這場比賽的設定</DialogDescription>
        </DialogHeader>
        <DialogBody>設定</DialogBody>
      </DialogContent>
    </Dialog>
  </>
);
