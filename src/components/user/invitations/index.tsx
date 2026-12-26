"use client";
import { TeamName } from "@/components/custom/team-name";
import { NewTeamWindow } from "@/components/team/windows/new-team-window";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Item,
  ItemContent,
  ItemFooter,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/use-toast";
import { PlayerStatus } from "@/entities/player";
import { useActiveTeamPreference } from "@/hooks/use-active-team-preference";
import { useUser, useUserPlayers } from "@/hooks/use-data";
import { usePageWindow } from "@/hooks/use-page-window";
import { apiClient } from "@/lib/api/api-client";
import { showErrorToast } from "@/lib/api/error-toast";
import type { UserPlayerView } from "@/lib/features/team/types";
import { useState } from "react";
import { FiPlus } from "react-icons/fi";
import {
  RiCheckLine,
  RiCloseLine,
  RiGroupLine,
  RiInformationLine,
} from "react-icons/ri";

export const Invitations = ({ className }: { className?: string }) => {
  const { user } = useUser();
  const newTeamWindow = usePageWindow();

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>隊伍邀請</CardTitle>
      </CardHeader>
      <Message />
      <InvitationList userId={user?.id} />
      <Separator content="沒有找到你的隊伍嗎？你可以..." />
      <Button size="lg" onClick={newTeamWindow.open}>
        <FiPlus />
        建立隊伍
      </Button>
      <CardDescription className="text-center">
        或聯絡你的隊伍管理者
      </CardDescription>
      {newTeamWindow.isOpen && <NewTeamWindow onClose={newTeamWindow.close} />}
    </Card>
  );
};

function InvitationList({ userId }: { userId?: string }) {
  const { players, isLoading, mutate } = useUserPlayers(userId);
  const { toast } = useToast();
  const { save } = useActiveTeamPreference();
  const [processingId, setProcessingId] = useState<string | null>(null);
  const invitedPlayers = players.filter(
    (p) => p.status === PlayerStatus.INVITED,
  );

  const handleInvitation = async (
    playerId: string,
    action: "accept" | "reject",
  ): Promise<void> => {
    setProcessingId(playerId);
    try {
      await apiClient(`/api/players/${playerId}/invitations`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      toast(
        action === "accept"
          ? { title: "邀請已接受", description: "您已加入隊伍" }
          : { title: "邀請已拒絕" },
      );
      const joined = players.find((p) => p.id === playerId);
      if (action === "accept" && userId && joined?.teamId) {
        await save({
          userId,
          teamId: joined.teamId,
        });
      }
    } catch (err) {
      showErrorToast(err, toast);
    } finally {
      mutate();
      setProcessingId(null);
    }
  };

  if (isLoading) {
    return (
      <ItemGroup className="flex flex-col">
        <InvitationItemSkeleton />
        <InvitationItemSkeleton />
        <InvitationItemSkeleton />
      </ItemGroup>
    );
  }

  return (
    <ItemGroup className="flex flex-col">
      {invitedPlayers.map((player) => (
        <InvitationItem
          key={player.id}
          player={player}
          processingId={processingId}
          handleInvitation={handleInvitation}
        />
      ))}
    </ItemGroup>
  );
}

function InvitationItem({
  player,
  processingId,
  handleInvitation,
}: {
  player: UserPlayerView;
  processingId: string | null;
  handleInvitation: (id: string, action: "accept" | "reject") => void;
}) {
  return (
    <Item className="items-start hover:bg-muted/50">
      <ItemMedia variant="icon">
        <RiGroupLine className="h-4 w-4" />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="h-control max-w-full">
          {player.teamName && (
            <Dialog>
              <DialogTrigger
                aria-label={`查看完整隊名：${player.teamName}`}
                render={
                  <Button
                    variant="ghost"
                    className="max-w-full min-w-0 gap-1 px-0 text-body-list"
                  />
                }
              >
                <TeamName>{player.teamName}</TeamName>
                <RiInformationLine aria-hidden className="shrink-0" />
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>完整隊名</DialogTitle>
                </DialogHeader>
                <DialogBody>
                  <DialogDescription className="wrap-anywhere">
                    {player.teamName}
                  </DialogDescription>
                </DialogBody>
              </DialogContent>
            </Dialog>
          )}
        </ItemTitle>
        <ItemFooter className="relative z-10 flex w-fit items-center gap-2">
          <Button
            className="pr-3 pl-2"
            onClick={() => handleInvitation(player.id, "accept")}
            aria-label="接受邀請"
            loading={processingId === player.id}
            disabled={processingId !== null}
          >
            <RiCheckLine className="size-5" />
            接受邀請
          </Button>
          <Button
            variant="secondary"
            className="pr-3 pl-2"
            onClick={() => handleInvitation(player.id, "reject")}
            aria-label="拒絕邀請"
            loading={processingId === player.id}
            disabled={processingId !== null}
          >
            <RiCloseLine className="size-5" />
            拒絕邀請
          </Button>
        </ItemFooter>
      </ItemContent>
    </Item>
  );
}

function InvitationItemSkeleton() {
  return (
    <Item className="items-start hover:bg-muted/50">
      <ItemMedia variant="icon">
        <Skeleton className="size-4" />
      </ItemMedia>
      <ItemContent>
        <ItemTitle className="h-control max-w-full">
          <Skeleton className="h-4 w-32" />
        </ItemTitle>
        <ItemFooter className="flex w-fit items-center gap-2">
          <Skeleton className="h-8 w-23" />
          <Skeleton className="h-8 w-23" />
        </ItemFooter>
      </ItemContent>
    </Item>
  );
}

const Message = () => {
  return (
    <Alert className="w-full">
      <AlertTitle>歡迎使用 VolleyBro !</AlertTitle>
      <AlertDescription>
        請查看下方隊伍邀請。若您的隊伍是初次使用
        VolleyBro，請點選下方按鈕創建隊伍。
      </AlertDescription>
    </Alert>
  );
};
