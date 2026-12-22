"use client";
import { EntriesEdit } from "@/components/game/options/edit";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useEditingGuard } from "@/hooks/use-editing-guard";
import { useAppSelector } from "@/lib/redux/hooks";
import { useRef } from "react";

export const EntriesEditDialog = ({ gameId }: { gameId: string }) => {
  const isEditing = useAppSelector((state) =>
    Boolean(state.game.editing.entryDraft.id),
  );
  const { writing, guardDismiss, leaveEditing } = useEditingGuard();
  const openerRef = useRef<HTMLElement | null>(null);
  const openerDrawerRef = useRef<HTMLElement | null>(null);

  const handleOpenAutoFocus = () => {
    openerRef.current = document.activeElement as HTMLElement | null;
    openerDrawerRef.current =
      openerRef.current?.closest<HTMLElement>("[role=dialog]") ?? null;
  };

  const handleCloseAutoFocus = (event: Event) => {
    event.preventDefault();
    const target = openerRef.current?.isConnected ? openerRef : openerDrawerRef;
    target.current?.focus({ preventScroll: true });
  };

  return (
    <Dialog
      open={isEditing}
      onOpenChange={(open) => {
        if (!open) leaveEditing();
      }}
    >
      <DialogContent
        size="lg"
        onOpenAutoFocus={handleOpenAutoFocus}
        onCloseAutoFocus={handleCloseAutoFocus}
        onEscapeKeyDown={guardDismiss}
        onInteractOutside={guardDismiss}
      >
        <EntriesEdit gameId={gameId} writing={writing} />
      </DialogContent>
    </Dialog>
  );
};
