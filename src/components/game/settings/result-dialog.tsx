"use client";
import { MatchResultEditor } from "@/components/game/settings/match-result";
import {
  Dialog,
  DialogContent,
  type DialogRootChangeDetails,
} from "@/components/ui/dialog";
import { useState } from "react";

export const MatchResultDialog = ({
  gameId,
  open,
  onOpenChange,
}: {
  gameId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const [isSaving, setIsSaving] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(next: boolean, details: DialogRootChangeDetails) => {
        if (isSaving) details.cancel();
        else onOpenChange(next);
      }}
    >
      <DialogContent size="lg">
        <MatchResultEditor
          gameId={gameId}
          controls={{
            isSaving,
            setIsSaving,
            close: () => onOpenChange(false),
          }}
          onSaved={() => {}}
        />
      </DialogContent>
    </Dialog>
  );
};
