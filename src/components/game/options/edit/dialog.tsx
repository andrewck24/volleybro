"use client";
import { DraftQuestion } from "@/components/game/new/draft-question";
import { EntriesEdit } from "@/components/game/options/edit";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useBackConfirmation } from "@/hooks/use-back-confirmation";
import { useEditingGuard } from "@/hooks/use-editing-guard";
import { useAppSelector } from "@/lib/redux/hooks";
import { useRef, useState } from "react";

export const EntriesEditDialog = ({
  gameId,
  onReopened,
}: {
  gameId: string;
  onReopened?: () => void;
}) => {
  const isEditing = useAppSelector((state) =>
    Boolean(state.game.editing.entryDraft.id),
  );
  const { writing, guardDismiss, leaveEditing } = useEditingGuard();
  const [isUnsaved, setIsUnsaved] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  if (isUnsaved && !isEditing) setIsUnsaved(false);
  const { confirming, confirmLeave, cancelLeave } = useBackConfirmation(
    isUnsaved,
    leaveEditing,
  );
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
    <>
      <Dialog
        open={isEditing}
        onOpenChange={(open, details) => {
          if (open) return;
          guardDismiss(details);
          if (isUnsaved && !writing) {
            details.cancel();
            setIsClosing(true);
            return;
          }
          leaveEditing();
        }}
      >
        <DialogContent
          size="lg"
          initialFocus={rememberOpener}
          finalFocus={returnFocus}
        >
          <EntriesEdit
            gameId={gameId}
            writing={writing}
            onUnsaved={() => setIsUnsaved(true)}
            onReopened={onReopened}
          />
        </DialogContent>
      </Dialog>
      <DraftQuestion
        open={isClosing || confirming}
        title="要捨棄這次修改嗎？"
        description="這次修改尚未儲存。"
        action="捨棄修改"
        canCloseWithEscape
        onCancel={() => {
          setIsClosing(false);
          cancelLeave();
        }}
        onConfirm={() => {
          setIsClosing(false);
          confirmLeave();
        }}
      />
    </>
  );
};
