"use client";
import { EditDialogContainer } from "@/components/layout/edit-dialog-container";
import Lineup from "@/components/team/lineup";
import { DialogBody } from "@/components/ui/dialog";

export function LineupWindow({
  teamId,
  onClose,
}: {
  teamId: string;
  onClose: () => void;
}) {
  return (
    <EditDialogContainer
      title="陣容設定"
      fullPageHref={`/team/${teamId}/lineup`}
      isDirty={false}
      clearDraft={() => {}}
      onClose={onClose}
    >
      <DialogBody>
        <Lineup teamId={teamId} isDialog />
      </DialogBody>
    </EditDialogContainer>
  );
}
