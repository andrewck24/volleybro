"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { ReadErrorPage } from "@/components/custom/error/read-error-page";
import { Button } from "@/components/ui/button";
import type { ErrorMessage } from "@/lib/api/error-messages";
import { resolveErrorDisplay } from "@/lib/api/error-toast";
import { errorInsteadOf, isMissing } from "@/lib/api/read-error";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { DialogBody, DialogFooter } from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormSubmitError,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useFormDraft } from "@/hooks/use-form-draft";
import { useLeavePageWarning } from "@/hooks/use-leave-page-warning";
import { useActiveTeamPreference } from "@/hooks/use-active-team-preference";
import {
  teamReadKey,
  userPlayersKey,
  useTeam,
  useUser,
} from "@/hooks/use-data";
import { apiClient } from "@/lib/api/api-client";
import type { TeamView } from "@/lib/features/team/types";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type Resolver } from "react-hook-form";
import { RiSaveLine } from "react-icons/ri";
import { useSWRConfig } from "swr";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TEAM_NICKNAME_HINT,
  TeamNicknameSchema,
} from "@/lib/features/team/nickname";
import { z } from "zod";

const JSON_HEADERS = { "Content-Type": "application/json" } as const;

export const TeamSchema = z
  .object({
    name: z
      .string()
      .min(1, { message: "隊伍名稱不得為空" })
      .max(20, { message: "請輸入長度小於 20 的隊伍名稱" }),
    nickname: TeamNicknameSchema,
  })
  .required();

export type TeamFormValues = z.infer<typeof TeamSchema>;

interface TeamFormProps {
  draftKey: string;
  defaultValues?: Partial<TeamFormValues>;
  onSubmit: (data: TeamFormValues) => Promise<void>;
  onStateChange?: (isDirty: boolean) => void;
  className?: string;
}

const TeamForm = ({
  draftKey,
  defaultValues,
  onSubmit,
  onStateChange,
  className,
}: TeamFormProps) => {
  const [submitError, setSubmitError] = useState<ErrorMessage>();
  const { form, clearDraft } = useFormDraft<TeamFormValues>(draftKey, {
    resolver: zodResolver(TeamSchema) as Resolver<TeamFormValues>,
    defaultValues: {
      name: defaultValues?.name ?? "",
      nickname: defaultValues?.nickname ?? "",
    },
  });
  const { isDirty } = form.formState;
  useLeavePageWarning(isDirty);

  useEffect(() => {
    if (!defaultValues || isDirty) return;
    const values = form.getValues();
    if (values.name || values.nickname) return;
    form.reset({
      name: defaultValues.name ?? "",
      nickname: defaultValues.nickname ?? "",
    });
  }, [defaultValues, form, isDirty]);

  useEffect(() => {
    onStateChange?.(isDirty);
  }, [isDirty, onStateChange]);

  const handleSubmit = form.handleSubmit(async (data) => {
    setSubmitError(undefined);
    try {
      await onSubmit(data);
      clearDraft();
    } catch (e) {
      setSubmitError(resolveErrorDisplay(e));
    }
  });

  return (
    <Form form={form} onSubmit={handleSubmit} className="min-h-0 flex-1 gap-0">
      <DialogBody>
        <Card className={className}>
          <CardHeader>
            <CardTitle>編輯隊伍資訊</CardTitle>
          </CardHeader>
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>隊伍名稱</FormLabel>
                <FormControl>
                  <Input placeholder="日本國家男子排球隊" {...field} />
                </FormControl>
                <FormDescription>請輸入 20 字以內的隊伍全名</FormDescription>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="nickname"
            render={({ field }) => (
              <FormItem>
                <FormLabel>隊伍簡稱</FormLabel>
                <FormControl>
                  <Input placeholder="RYUJIN" {...field} />
                </FormControl>
                <FormDescription>{TEAM_NICKNAME_HINT}</FormDescription>
              </FormItem>
            )}
          />
        </Card>
      </DialogBody>
      <DialogFooter className="flex-col gap-2 sm:flex-col sm:items-end sm:space-x-0">
        <FormSubmitError error={submitError} />
        <Button
          type="submit"
          size="lg"
          loading={form.formState.isSubmitting}
          loadingText={defaultValues?.name ? "儲存中" : "建立中"}
        >
          <RiSaveLine />
          {defaultValues?.name ? "儲存修改" : "建立隊伍"}
        </Button>
      </DialogFooter>
    </Form>
  );
};

export default TeamForm;

export function EditTeamWorkspace({ teamId }: { teamId: string }) {
  const router = useRouter();
  const { team, error, mutate } = useTeam(teamId);

  const onSubmit = async (formData: TeamFormValues) => {
    const teamData = await apiClient<TeamView>(`/api/teams/${teamId}`, {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify(formData),
    });
    mutate({ ...team, ...teamData }, { revalidate: true });
    router.replace(`/team/${teamId}?tab=about`);
  };

  const readError = errorInsteadOf(team, error);
  if (readError)
    return (
      <ReadErrorPage
        errors={[readError]}
        onRetry={() => mutate()}
        isParentMissing={isMissing(readError)}
      />
    );
  if (!team) return <EditTeamSkeleton />;

  return (
    <TeamForm
      draftKey={`draft:team:${teamId}`}
      defaultValues={team}
      onSubmit={onSubmit}
      className="w-full"
    />
  );
}

export function EditTeamSkeleton() {
  return (
    <Card className="w-full space-y-4 p-4">
      <Skeleton className="h-5 w-24" />
      <div className="space-y-2">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-control w-full" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-12" />
        <Skeleton className="h-control w-full" />
      </div>
      <Skeleton className="h-control-lg w-full" />
    </Card>
  );
}

export function NewTeamWorkspace({
  onStateChange,
  onCreated,
}: Pick<TeamFormProps, "onStateChange"> & {
  onCreated?: (teamId: string) => void;
}) {
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const { user } = useUser();
  const { save } = useActiveTeamPreference();

  const onSubmit = async (formData: TeamFormValues) => {
    const team = await apiClient<TeamView>("/api/teams", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(formData),
    });
    mutate(teamReadKey(team.id, user?.id), team, false);
    if (user) {
      await save({ userId: user.id, teamId: team.id });
      mutate(userPlayersKey(user.id));
    }
    if (onCreated) {
      onCreated(team.id);
    } else {
      router.replace(`/team/${team.id}?tab=about`);
    }
  };

  return (
    <TeamForm
      draftKey="draft:team:new"
      onSubmit={onSubmit}
      onStateChange={onStateChange}
      className="w-full"
    />
  );
}
