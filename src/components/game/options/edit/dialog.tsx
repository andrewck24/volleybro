"use client";
import { EntriesEdit } from "@/components/game/options/edit";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useBackGesture } from "@/hooks/use-back-gesture";
import { useEditingGuard } from "@/hooks/use-editing-guard";
import { useAppSelector } from "@/lib/redux/hooks";
import { useRef } from "react";

export const EntriesEditDialog = ({ gameId }: { gameId: string }) => {
  const isEditing = useAppSelector((state) =>
    Boolean(state.game.editing.entryDraft.id),
  );
  const { writing, guardDismiss, leaveEditing } = useEditingGuard();
  useBackGesture({
    isOpen: isEditing,
    isBlocked: writing,
    onBack: leaveEditing,
  });
  const openerRef = useRef<HTMLElement | null>(null);
  const openerDrawerRef = useRef<HTMLElement | null>(null);

  const rememberOpener = () => {
    openerRef.current = document.activeElement as HTMLElement | null;
    openerDrawerRef.current =
      openerRef.current?.closest<HTMLElement>("[role=dialog]") ?? null;
    return true;
  };

  const returnFocus = () => {
    if (openerRef.current?.isConnected) return openerRef.current;
    openerDrawerRef.current?.focus({ preventScroll: true });
    return false;
  };

  return (
    <Dialog
      open={isEditing}
      onOpenChange={(open, details) => {
        if (open) return;
        guardDismiss(details);
        leaveEditing();
      }}
    >
      <DialogContent
        size="lg"
        initialFocus={rememberOpener}
        finalFocus={returnFocus}
      >
        <EntriesEdit gameId={gameId} writing={writing} />
      </DialogContent>
    </Dialog>
  );
};
