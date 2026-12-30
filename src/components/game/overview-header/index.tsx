"use client";
import { LargeDrawerContent } from "@/components/game/large-drawer";
import { MatchSettings } from "@/components/game/settings";
import { SettingsTabs } from "@/components/game/settings/settings-tabs";
import { SavedStatus } from "@/components/game/settings/setting-row";
import { Button } from "@/components/ui/button";
import { DialogHeader } from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerHandle,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { usePageWindow } from "@/hooks/use-page-window";
import type { GameView } from "@/lib/features/game/types";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RiArrowLeftSLine, RiCloseLine, RiSettings3Line } from "react-icons/ri";

export const Header = ({ game }: { game: GameView }) => {
  const router = useRouter();
  const settings = usePageWindow();
  const [isSaved, setIsSaved] = useState(false);

  return (
    <header className="fixed top-0 left-0 z-10 flex h-[calc(env(safe-area-inset-top)+var(--header-height))] w-full flex-row items-center justify-center gap-4 overscroll-none bg-background px-[5%] pt-[env(safe-area-inset-top)]">
      <Button
        onClick={() => router.push("/home")}
        variant="glass"
        size="icon"
        aria-label="回到首頁"
      >
        <RiArrowLeftSLine aria-hidden />
      </Button>
      <h1 className="flex-1 text-[1.25rem]">比賽總覽</h1>
      <Drawer
        open={settings.isOpen}
        onOpenChange={(open) => {
          if (open) {
            setIsSaved(false);
            settings.open();
          } else {
            settings.close();
          }
        }}
      >
        <DrawerTrigger
          render={<Button variant="glass" size="icon" aria-label="比賽設定" />}
        >
          <RiSettings3Line aria-hidden />
        </DrawerTrigger>
        <LargeDrawerContent className="max-w-page">
          <DrawerHandle />
          <DialogHeader
            leading={
              <DrawerClose
                render={
                  <Button variant="glass" size="icon" aria-label="關閉" />
                }
              >
                <RiCloseLine aria-hidden />
              </DrawerClose>
            }
            trailing={<SavedStatus isSaved={isSaved} />}
          >
            <DrawerTitle className="text-xl leading-tight font-medium">
              比賽設定
            </DrawerTitle>
            <DrawerDescription className="sr-only">
              這場比賽的設定
            </DrawerDescription>
          </DialogHeader>
          <SettingsTabs onClickCapture={() => setIsSaved(false)}>
            <MatchSettings game={game} onSaved={() => setIsSaved(true)} />
          </SettingsTabs>
        </LargeDrawerContent>
      </Drawer>
    </header>
  );
};
