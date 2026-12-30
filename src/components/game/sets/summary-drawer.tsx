"use client";
import { LargeDrawerContent } from "@/components/game/large-drawer";
import { EntriesEditDialog } from "@/components/game/options/edit/dialog";
import { GameOptionsSummary } from "@/components/game/options/summary";
import { SetSettings } from "@/components/game/settings";
import { SavedStatus } from "@/components/game/settings/setting-row";
import { UnsentNotice } from "@/components/game/unsent-notice";
import { Button } from "@/components/ui/button";
import { DialogHeader } from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerHandle,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useGame } from "@/hooks/use-data";
import type { ResultRoute } from "@/hooks/use-follow-result";
import { gameActions } from "@/lib/features/game/game-slice";
import { getSetScores } from "@/lib/features/game/helpers";
import { useAppDispatch } from "@/lib/redux/hooks";
import { useState, type RefObject } from "react";
import { RiCloseLine } from "react-icons/ri";

export const SetSummaryDrawer = ({
  gameId,
  setIndex,
  open,
  onOpenChange,
  finalFocus,
  onReopened,
}: {
  gameId: string;
  setIndex: number;
  open: boolean;
  onOpenChange: () => void;
  finalFocus: RefObject<HTMLButtonElement | null>;
  onReopened: () => void;
}) => (
  <Drawer open={open} onOpenChange={onOpenChange}>
    <LargeDrawerContent bottomSpacing={24} finalFocus={finalFocus}>
      <SetSummaryContent
        key={setIndex}
        gameId={gameId}
        setIndex={setIndex}
        onReopened={onReopened}
      />
    </LargeDrawerContent>
  </Drawer>
);

const SetSummaryContent = ({
  gameId,
  setIndex,
  onReopened,
}: {
  gameId: string;
  setIndex: number;
  onReopened: () => void;
}) => {
  const dispatch = useAppDispatch();
  const { game } = useGame(gameId);
  const [isSaved, setIsSaved] = useState(false);
  const route: ResultRoute = {
    page: "overview",
    setIndex,
    onLeave: onReopened,
  };
  const scores = game && getSetScores(game, setIndex);

  const fixEntry = (entryId: string) => {
    if (!game) return;
    const entryIndex =
      game.sets[setIndex]?.entries.findIndex(({ id }) => id === entryId) ?? -1;
    if (entryIndex !== -1)
      dispatch(gameActions.setEditingEntryStatus({ game, entryIndex }));
  };

  return (
    <>
      <DrawerHandle />
      <DialogHeader
        leading={
          <DrawerClose
            render={<Button variant="glass" size="icon" aria-label="關閉" />}
          >
            <RiCloseLine aria-hidden />
          </DrawerClose>
        }
        trailing={<SavedStatus isSaved={isSaved} />}
      >
        <DrawerTitle>
          第 {setIndex + 1} 局{scores && ` · ${scores.home}：${scores.away}`}
        </DrawerTitle>
        <DrawerDescription className="sr-only">
          逐球紀錄與本局設定
        </DrawerDescription>
      </DialogHeader>
      <Tabs className="min-h-0 flex-1" defaultValue="entries">
        <TabsList
          className="grid h-11 shrink-0 grid-cols-2 border-b"
          aria-label="本局"
        >
          <TabsTrigger value="entries">逐球紀錄</TabsTrigger>
          <TabsTrigger value="settings">本局設定</TabsTrigger>
        </TabsList>
        <TabsContent
          value="entries"
          className="min-h-0 flex-1 overflow-y-auto px-gutter pt-1 pb-6 focus-visible:ring-inset"
        >
          <UnsentNotice gameId={gameId} setIndex={setIndex} onFix={fixEntry} />
          <GameOptionsSummary gameId={gameId} />
        </TabsContent>
        <TabsContent
          value="settings"
          className="min-h-0 flex-1 overflow-y-auto px-gutter pt-1 pb-6 focus-visible:ring-inset"
          onClickCapture={() => setIsSaved(false)}
        >
          <SetSettings
            gameId={gameId}
            setIndex={setIndex}
            route={route}
            onSaved={() => setIsSaved(true)}
          />
        </TabsContent>
      </Tabs>
      <EntriesEditDialog gameId={gameId} route={route} />
    </>
  );
};
