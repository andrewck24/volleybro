"use client";

import { ReadErrorPage } from "@/components/custom/error/read-error-page";
import { ServerErrorState } from "@/components/custom/error/server-error-state";
import { MembershipSection } from "@/components/team/players/membership-section";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DialogBody } from "@/components/ui/dialog";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormSubmitError,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/use-toast";
import { canManageTeam, narrowPlayer } from "@/entities/player";
import { usePlayer, useTeam, useTeamPlayers, useUser } from "@/hooks/use-data";
import {
  useHeldReadError,
  useInlineReadErrors,
  useShownReadErrorKind,
} from "@/hooks/use-inline-read-errors";
import { apiClient } from "@/lib/api/api-client";
import type { ErrorMessage } from "@/lib/api/error-messages";
import { resolveErrorDisplay } from "@/lib/api/error-toast";
import { errorInsteadOf, isMissing } from "@/lib/api/read-error";
import { POSITION_OPTIONS } from "@/lib/constants/labels";
import type { PlayerView } from "@/lib/features/team/types";
import {
  UpdatePlayerInfoSchema,
  type UpdatePlayerInfoInput,
} from "@/interface/validations/player";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { FiUser } from "react-icons/fi";
import { useEffect, useState } from "react";
import { type Resolver } from "react-hook-form";
import { RiSaveLine } from "react-icons/ri";
import { useFormDraft } from "@/hooks/use-form-draft";
import { useLeavePageWarning } from "@/hooks/use-leave-page-warning";
import { useSWRConfig } from "swr";

interface EditFormProps {
  teamId: string;
  playerId: string;
  isDialog?: boolean;
  onStateChange?: (isDirty: boolean) => void;
  onSuccess?: () => void;
}

export function EditForm({
  teamId,
  playerId,
  isDialog = false,
  onStateChange,
  onSuccess,
}: EditFormProps) {
  const { player, error, mutate } = usePlayer(playerId);
  const { user } = useUser();
  const {
    team,
    error: teamError,
    isValidating: isTeamValidating,
    mutate: mutateTeam,
  } = useTeam(teamId);
  const {
    players: teamPlayers,
    error: teamPlayersError,
    isValidating: isTeamPlayersValidating,
    mutate: mutateTeamPlayers,
  } = useTeamPlayers(teamId);

  let content;
  const readError = errorInsteadOf(player, error);
  const isPlayerUnresolved = !player || !!readError;
  useInlineReadErrors([readError]);
  useShownReadErrorKind(
    isDialog && isMissing(readError) ? "dataNotFound" : undefined,
  );
  useHeldReadError(isPlayerUnresolved, `/api/teams/${teamId}`, {
    error: teamError,
    isValidating: isTeamValidating,
  });
  useHeldReadError(isPlayerUnresolved, `/api/teams/${teamId}/players`, {
    error: teamPlayersError,
    isValidating: isTeamPlayersValidating,
  });
  const handleRetry = () =>
    Promise.all([mutate(), mutateTeam(), mutateTeamPlayers()]);
  if (readError && !isDialog) {
    content = (
      <ReadErrorPage
        errors={[readError, teamError, teamPlayersError]}
        onRetry={handleRetry}
        isParentMissing={isMissing(teamError)}
      />
    );
  } else if (isMissing(readError)) {
    content = (
      <Empty>
        <EmptyMedia variant="icon">
          <FiUser />
        </EmptyMedia>
        <EmptyHeader>
          <EmptyTitle>找不到球員</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  } else if (readError) {
    content = <ServerErrorState error={readError} onRetry={handleRetry} />;
  } else if (!player) {
    content = <PlayerEditFormSkeleton />;
  } else {
    const currentUserPlayer = teamPlayers?.find((p) => p.userId === user?.id);
    const showMembership =
      currentUserPlayer && canManageTeam(narrowPlayer(currentUserPlayer));

    content = (
      <Card className="py-8">
        <InfoSection
          player={player}
          teamId={teamId}
          onStateChange={onStateChange}
          onSuccess={onSuccess}
        />
        {showMembership && (
          <>
            <Separator />
            <MembershipSection
              player={player}
              teamId={teamId}
              ownerPlayerId={team?.ownerPlayerId}
              isCurrentOwner={currentUserPlayer.id === team?.ownerPlayerId}
              isSelf={currentUserPlayer.id === player.id}
            />
          </>
        )}
      </Card>
    );
  }

  return <DialogBody>{content}</DialogBody>;
}

function PlayerEditFormSkeleton() {
  return (
    <Card className="space-y-4 py-8">
      <Skeleton className="mt-0.5 mb-4.5 h-4 w-16" />{" "}
      <div className="space-y-2">
        <Skeleton className="my-0.5 h-4 w-12" />
        <Skeleton className="h-control w-full" />
      </div>
      <div className="space-y-2">
        <Skeleton className="my-0.5 h-4 w-8" />
        <Skeleton className="h-control w-full" />
      </div>
      <div className="space-y-2">
        <Skeleton className="my-0.5 h-4 w-8" />
        <Skeleton className="h-control w-full" />
      </div>
      <Skeleton className="h-control-lg w-full" />{" "}
    </Card>
  );
}

function InfoSection({
  player,
  teamId,
  onStateChange,
  onSuccess,
}: {
  player: PlayerView;
  teamId: string;
  onStateChange?: (isDirty: boolean) => void;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { mutate } = useSWRConfig();

  const [submitError, setSubmitError] = useState<ErrorMessage>();
  const { form, clearDraft } = useFormDraft<UpdatePlayerInfoInput>(
    `draft:player:${player.id}`,
    {
      resolver: zodResolver(
        UpdatePlayerInfoSchema,
      ) as Resolver<UpdatePlayerInfoInput>,
      defaultValues: {
        name: player.name,
        number: player.number,
        position: player.position,
      },
    },
  );
  const { isDirty } = form.formState;
  useLeavePageWarning(isDirty);

  useEffect(() => {
    onStateChange?.(isDirty);
  }, [isDirty, onStateChange]);

  const handleSubmit = form.handleSubmit(async (data) => {
    setSubmitError(undefined);
    try {
      await apiClient(`/api/players/${player.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      toast({ title: "已更新", description: "球員資訊已更新" });
      mutate(`/api/players/${player.id}`);
      mutate(`/api/teams/${teamId}/players`);
      clearDraft();
      if (onSuccess) {
        onSuccess();
      } else {
        router.replace(`/team/${teamId}/players/${player.id}`);
      }
    } catch (error) {
      setSubmitError(resolveErrorDisplay(error));
    }
  });

  return (
    <Form form={form} onSubmit={handleSubmit} className="space-y-4">
      <h3 className="text-sm font-medium">基本資訊</h3>
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>姓名</FormLabel>
            <FormControl>
              <Input {...field} value={field.value ?? ""} />
            </FormControl>
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="number"
        render={({ field: { onChange, value, ...rest } }) => (
          <FormItem>
            <FormLabel>背號</FormLabel>
            <FormControl>
              <Input
                type="number"
                min={0}
                max={99}
                value={value ?? ""}
                onChange={(e) =>
                  onChange(
                    e.target.value ? parseInt(e.target.value, 10) : undefined,
                  )
                }
                {...rest}
              />
            </FormControl>
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="position"
        render={({ field }) => (
          <FormItem>
            <FormLabel>位置</FormLabel>
            <Select
              items={POSITION_OPTIONS}
              onValueChange={(v) =>
                field.onChange(v === "NONE" ? undefined : v)
              }
              value={field.value ?? "NONE"}
            >
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="選擇位置" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {Object.entries(POSITION_OPTIONS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormItem>
        )}
      />
      <FormSubmitError error={submitError} />
      <Button
        type="submit"
        size="lg"
        className="w-full"
        loading={form.formState.isSubmitting}
        loadingText="儲存中"
      >
        <RiSaveLine />
        儲存變更
      </Button>
    </Form>
  );
}
