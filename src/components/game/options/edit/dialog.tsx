"use client";
import { DraftQuestion } from "@/components/game/new/draft-question";
import { EntriesEdit, type SendState } from "@/components/game/options/edit";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useBackConfirmation } from "@/hooks/use-back-confirmation";
import { useEditingGuard } from "@/hooks/use-editing-guard";
import type { SavedHandler } from "@/hooks/use-reported-save";
import { useAppSelector } from "@/lib/redux/hooks";
import { useRef, useState } from "react";

export const EntriesEditDialog = ({
  gameId,
  onSaved,
}: {
  gameId: string;
  onSaved?: SavedHandler;
}) => {
  const isEditing = useAppSelector((state) =>
    Boolean(state.game.editing.entryDraft.id),
  );
  const { writing, guardDismiss, leaveEditing } = useEditingGuard();
  const [send, setSend] = useState<SendState>("idle");
  const [guardsBack, setGuardsBack] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const isUnsaved = send === "unsaved" || send === "signed-out";
  const { confirming, confirmLeave, cancelLeave } = useBackConfirmation(
    guardsBack,
    leaveEditing,
  );

  const changeSend = (next: SendState) => {
    setSend(next);
    if (next !== "sending") setGuardsBack(next === "unsaved");
    setIsClosing(false);
    cancelLeave();
  };
  if (!isEditing && (send !== "idle" || guardsBack)) changeSend("idle");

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
          onSendChange={changeSend}
          onSaved={onSaved}
        />
        <DraftQuestion
          open={send !== "sending" && (isClosing || confirming)}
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
      </DialogContent>
    </Dialog>
  );
};
