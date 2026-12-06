"use client";
import { LargeDrawerContent } from "@/components/game/large-drawer";
import { GameOptionsSummary } from "@/components/game/options/summary";
import {
  Drawer,
  DrawerDescription,
  DrawerHandle,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";

export const SetSummaryDrawer = ({
  gameId,
  setIndex,
  open,
  onOpenChange,
}: {
  gameId: string;
  setIndex: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
    <LargeDrawerContent>
      <DrawerHandle />
      <DrawerHeader className="px-(--page-gutter) pb-[13px] text-left">
        <DrawerTitle>第 {setIndex + 1} 局逐球記錄</DrawerTitle>
        <DrawerDescription className="sr-only">逐球紀錄頁面</DrawerDescription>
      </DrawerHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-(--page-gutter) pt-[3px] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <GameOptionsSummary gameId={gameId} />
      </div>
    </LargeDrawerContent>
  </Drawer>
);
