"use client";
import { EditDialogContainer } from "@/components/layout/edit-dialog-container";
import { NewTeamWorkspace } from "@/components/team/form";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

export function NewTeamWindow({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [isDirty, setIsDirty] = useState(false);

  const clearDraft = useCallback(() => {
    try {
      sessionStorage.removeItem("draft:team:new");
    } catch {}
  }, []);

  const handleCreated = (teamId: string) => {
    onClose();
    router.push(`/team/${teamId}?tab=about`);
  };

  return (
    <EditDialogContainer
      title="建立球隊"
      fullPageHref="/team/new"
      isDirty={isDirty}
      clearDraft={clearDraft}
      onClose={onClose}
    >
      <NewTeamWorkspace onStateChange={setIsDirty} onCreated={handleCreated} />
    </EditDialogContainer>
  );
}
