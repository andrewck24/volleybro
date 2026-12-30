"use client";
import { RecordingPreference } from "@/components/game/settings/recording-preference";
import { DialogBody } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ReactNode } from "react";

export const SettingsTabs = ({
  onInteract,
  children,
}: {
  onInteract: () => void;
  children: ReactNode;
}) => (
  <Tabs
    className="min-h-0 flex-1"
    defaultValue="match"
    onValueChange={onInteract}
  >
    <TabsList
      className="grid h-11 shrink-0 grid-cols-2 border-b"
      aria-label="設定分類"
    >
      <TabsTrigger value="match">比賽</TabsTrigger>
      <TabsTrigger value="recording">記錄偏好</TabsTrigger>
    </TabsList>
    <DialogBody className="mt-0 pt-3" onClickCapture={onInteract}>
      <TabsContent value="match">{children}</TabsContent>
      <TabsContent value="recording">
        <RecordingPreference />
      </TabsContent>
    </DialogBody>
  </Tabs>
);
