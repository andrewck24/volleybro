"use client";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Item, ItemContent, ItemGroup } from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { forgetTeamRoute } from "@/components/layout/remembered-tab-routes";
import { useToast } from "@/components/ui/use-toast";
import { canManageTeam, narrowPlayer, PlayerStatus } from "@/entities/player";
import {
  useTeam,
  useTeamPlayers,
  useUser,
  userPlayersKey,
} from "@/hooks/use-data";
import { useActiveTeamPreference } from "@/hooks/use-active-team-preference";
import type { UserPlayerView } from "@/lib/features/team/types";
import { useSWRConfig } from "swr";
import { ErrorNotice } from "@/components/custom/error/error-notice";
import { ServerErrorState } from "@/components/custom/error/server-error-state";
import { apiClient } from "@/lib/api/api-client";
import type { ErrorMessage } from "@/lib/api/error-messages";
import { resolveErrorDisplay } from "@/lib/api/error-toast";
import { errorInsteadOf } from "@/lib/api/read-error";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RiEditBoxLine, RiGroupLine, RiInformationLine } from "react-icons/ri";

const TeamInfo = ({
  teamId,
  onEdit,
}: {
  teamId: string;
  onEdit: () => void;
}) => {
  const {
    team,
    isLoading: isTeamLoading,
    error: teamError,
    mutate: mutateTeam,
  } = useTeam(teamId);
  const {
    players,
    isLoading: isPlayersLoading,
    error: playersError,
    mutate,
  } = useTeamPlayers(teamId);
  const { user, isLoading: isUserLoading } = useUser();
  const { mutate: mutateCache } = useSWRConfig();
  const { discard } = useActiveTeamPreference();
  const { toast } = useToast();
  const router = useRouter();
  const [isLeaving, setIsLeaving] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveError, setLeaveError] = useState<ErrorMessage | null>(null);

  const blockingTeamError = errorInsteadOf(team, teamError);
  const blockingPlayersError = errorInsteadOf(players, playersError);

  if (
    !blockingTeamError &&
    !blockingPlayersError &&
    (isTeamLoading || isPlayersLoading || isUserLoading)
  )
    return <TeamInfoSkeleton />;

  if (blockingTeamError || blockingPlayersError || !team || !players)
    return (
      <ServerErrorState
        error={blockingTeamError}
        additionalError={blockingPlayersError}
        onRetry={() => {
          mutateTeam();
          mutate();
        }}
      />
    );

  const contents = [
    { key: "簡稱", value: team.nickname, icon: <RiInformationLine /> },
    { key: "人數", value: players.length, icon: <RiGroupLine /> },
  ];
  const currentUserPlayer = players?.find((p) => p.userId === user?.id);
  const isOwner =
    !!currentUserPlayer && currentUserPlayer.id === team.ownerPlayerId;
  const isAdmin =
    !!currentUserPlayer && canManageTeam(narrowPlayer(currentUserPlayer));
  const isJoined = currentUserPlayer?.status === PlayerStatus.JOINED;

  const handleLeaveTeam = async () => {
    setIsLeaving(true);
    setLeaveError(null);
    try {
      await apiClient(`/api/players/${currentUserPlayer!.id}/invitations`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "leave" }),
      });

      const memberships = await mutateCache<UserPlayerView[]>(
        userPlayersKey(user!.id),
        (players) =>
          players?.filter((player) => player.id !== currentUserPlayer!.id),
        { revalidate: false },
      );
      await discard({ userId: user!.id, teamId });
      forgetTeamRoute(teamId);
      if (memberships === undefined) void mutateCache(userPlayersKey(user!.id));
      setLeaveOpen(false);
      toast({ title: "已離開隊伍" });
      router.push("/user/invitations");
    } catch (err) {
      setLeaveError(resolveErrorDisplay(err));
    } finally {
      setIsLeaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>隊伍資訊</CardTitle>
        <p className="wrap-anywhere">{team.name}</p>
      </CardHeader>
      <ItemGroup className="gap-1">
        {contents.map(({ key, value, icon }) => (
          <Item key={key} className="py-2 text-xl">
            <div className="size-6 [&>svg]:size-6">{icon}</div>
            <ItemContent>
              <span className="text-muted-foreground">{key}</span>
            </ItemContent>
            <span className="font-medium">{value}</span>
          </Item>
        ))}
      </ItemGroup>
      {isAdmin && (
        <Button size="lg" onClick={onEdit}>
          <RiEditBoxLine /> 編輯隊伍資訊
        </Button>
      )}
      {isJoined && !isOwner && (
        <>
          <Separator />
          <AlertDialog
            open={leaveOpen}
            onOpenChange={(open) => {
              setLeaveOpen(open);
              if (!open) setLeaveError(null);
            }}
          >
            <AlertDialogTrigger
              disabled={isLeaving}
              render={<Button variant="ghost-destructive" className="w-full" />}
            >
              {isLeaving ? "離開中..." : "離開隊伍"}
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>確定要離開這個隊伍嗎？</AlertDialogTitle>
              </AlertDialogHeader>
              <AlertDialogBody>
                <AlertDialogDescription>
                  離開後將無法查看隊伍相關資訊與個人數據。此操作無法撤銷，若要重新加入需再次接受邀請。
                </AlertDialogDescription>
              </AlertDialogBody>
              {leaveError && <ErrorNotice message={leaveError} />}
              <AlertDialogFooter>
                <AlertDialogCancel>取消</AlertDialogCancel>
                <Button
                  variant="outline-destructive"
                  onClick={handleLeaveTeam}
                  loading={isLeaving}
                  loadingText="離開中..."
                >
                  確認離開
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </Card>
  );
};

function TeamInfoSkeleton() {
  return (
    <Card>
      <Skeleton className="my-1 h-7 w-28" />
      <ItemGroup className="gap-1">
        {Array.from({ length: 2 }, (_, i) => (
          <Item key={i} className="py-2 hover:bg-transparent">
            <Skeleton className="my-1 size-6" />
            <ItemContent>
              <Skeleton className="my-1 h-6 w-12" />
            </ItemContent>
            <Skeleton className="my-1 h-6 w-16" />
          </Item>
        ))}
      </ItemGroup>
    </Card>
  );
}

export default TeamInfo;
