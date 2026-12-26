"use client";
import { EditDialogContainer } from "@/components/layout/edit-dialog-container";
import { EditForm } from "@/components/team/players/edit-form";
import { useCallback, useState } from "react";

export function EditPlayerWindow({
  teamId,
  playerId,
  onClose,
}: {
  teamId: string;
  playerId: string;
  onClose: () => void;
}) {
  const [isDirty, setIsDirty] = useState(false);

  const clearDraft = useCallback(() => {
    try {
      sessionStorage.removeItem(`draft:player:${playerId}`);
    } catch {}
  }, [playerId]);

  return (
    <EditDialogContainer
      title="編輯球員"
      fullPageHref={`/team/${teamId}/players/${playerId}/edit`}
      isDirty={isDirty}
      clearDraft={clearDraft}
      onClose={onClose}
    >
      <EditForm
        teamId={teamId}
        playerId={playerId}
        isDialog
        onStateChange={setIsDirty}
        onSuccess={onClose}
      />
    </EditDialogContainer>
  );
}
