"use client";
import { MissingDataState } from "@/components/custom/error/missing-data-state";
import { ServerErrorState } from "@/components/custom/error/server-error-state";
import { EditDialogContainer } from "@/components/layout/edit-dialog-container";
import TeamForm, {
  EditTeamSkeleton,
  type TeamFormValues,
} from "@/components/team/form";
import { DialogBody } from "@/components/ui/dialog";
import { useTeam } from "@/hooks/use-data";
import { apiClient } from "@/lib/api/api-client";
import { errorInsteadOf, isMissing } from "@/lib/api/read-error";
import type { TeamView } from "@/lib/features/team/types";
import { useCallback, useState } from "react";
import { useSWRConfig } from "swr";

const JSON_HEADERS = { "Content-Type": "application/json" } as const;

export function EditTeamWindow({
  teamId,
  onClose,
}: {
  teamId: string;
  onClose: () => void;
}) {
  const { team, error, mutate } = useTeam(teamId);
  const { mutate: globalMutate } = useSWRConfig();
  const [isDirty, setIsDirty] = useState(false);

  const clearDraft = useCallback(() => {
    try {
      sessionStorage.removeItem(`draft:team:${teamId}`);
    } catch {}
  }, [teamId]);

  const onSubmit = async (formData: TeamFormValues) => {
    const teamData = await apiClient<TeamView>(`/api/teams/${teamId}`, {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify(formData),
    });
    mutate({ ...team, ...teamData }, false);
    globalMutate(`/api/teams/${teamId}`);
    onClose();
  };

  const readError = errorInsteadOf(team, error);

  return (
    <EditDialogContainer
      title="編輯球隊"
      fullPageHref={`/team/${teamId}/edit`}
      isDirty={isDirty}
      clearDraft={clearDraft}
      onClose={onClose}
    >
      {readError ? (
        <DialogBody>
          {isMissing(readError) ? (
            <MissingDataState errors={[readError]} />
          ) : (
            <ServerErrorState error={readError} onRetry={() => mutate()} />
          )}
        </DialogBody>
      ) : !team ? (
        <DialogBody>
          <EditTeamSkeleton />
        </DialogBody>
      ) : (
        <TeamForm
          draftKey={`draft:team:${teamId}`}
          defaultValues={team}
          onSubmit={onSubmit}
          onStateChange={setIsDirty}
          className="w-full"
        />
      )}
    </EditDialogContainer>
  );
}
