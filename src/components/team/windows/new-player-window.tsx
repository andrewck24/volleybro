"use client";
import { EditDialogContainer } from "@/components/layout/edit-dialog-container";
import { CreateForm } from "@/components/team/players/create-form";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

export function NewPlayerWindow({
  teamId,
  onClose,
}: {
  teamId: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [isDirty, setIsDirty] = useState(false);

  const clearDraft = useCallback(() => {
    try {
      sessionStorage.removeItem(`draft:player:new:${teamId}`);
    } catch {}
  }, [teamId]);

  const handleCreated = (playerId: string) => {
    onClose();
    router.push(`/team/${teamId}/players/${playerId}`);
  };

  return (
    <EditDialogContainer
      title="新增球員"
      fullPageHref={`/team/${teamId}/players/new`}
      isDirty={isDirty}
      clearDraft={clearDraft}
      onClose={onClose}
    >
      <CreateForm
        teamId={teamId}
        onStateChange={setIsDirty}
        onCreated={handleCreated}
      />
    </EditDialogContainer>
  );
}
