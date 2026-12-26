"use client";

import { ReadErrorPage } from "@/components/custom/error/read-error-page";
import { EditPlayerWindow } from "@/components/team/windows/edit-player-window";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Item, ItemContent, ItemGroup } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { PlayerStatus } from "@/entities/player";
import { usePlayer, useTeam } from "@/hooks/use-data";
import { useHeldReadError } from "@/hooks/use-inline-read-errors";
import { usePageWindow } from "@/hooks/use-page-window";
import { errorInsteadOf, isMissing } from "@/lib/api/read-error";
import {
  OWNER_LABEL,
  POSITION_LABELS,
  ROLE_LABELS,
} from "@/lib/constants/labels";
import { FiEdit2, FiUser } from "react-icons/fi";

export function PlayerInfo({ teamId, playerId }: PlayerInfoProps) {
  const editWindow = usePageWindow();

  return (
    <>
      <PlayerDetails
        teamId={teamId}
        playerId={playerId}
        onEdit={editWindow.open}
      />
      {editWindow.isOpen && (
        <EditPlayerWindow
          teamId={teamId}
          playerId={playerId}
          onClose={editWindow.close}
        />
      )}
    </>
  );
}

function PlayerDetails({
  teamId,
  playerId,
  onEdit,
}: PlayerInfoProps & { onEdit: () => void }) {
  const { player, error, mutate } = usePlayer(playerId);
  const {
    team,
    error: teamError,
    isValidating: isTeamValidating,
    mutate: mutateTeam,
    readErrorKey: teamReadErrorKey,
  } = useTeam(teamId);

  const positionLabel = player?.position
    ? POSITION_LABELS[player?.position]
    : undefined;
  const roleLabel =
    player && player.id === team?.ownerPlayerId
      ? OWNER_LABEL
      : player?.role && player.status !== PlayerStatus.NONE
        ? ROLE_LABELS[player.role]
        : undefined;

  const readError = errorInsteadOf(player, error);
  useHeldReadError(!player || !!readError, teamReadErrorKey, {
    error: teamError,
    isValidating: isTeamValidating,
  });

  if (readError)
    return (
      <ReadErrorPage
        errors={[readError, teamError]}
        onRetry={() => Promise.all([mutate(), mutateTeam()])}
        isParentMissing={isMissing(teamError)}
      />
    );
  if (!player) return <PlayerInfoSkeleton />;

  return (
    <Card className="py-8">
      <CardHeader className="flex flex-row items-center gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border">
          <FiUser className="h-8 w-8 text-muted-foreground" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="truncate text-xl font-bold">{player.name}</h2>
          <div className="flex gap-2">
            {roleLabel && <Badge variant="secondary">{roleLabel}</Badge>}
          </div>
        </div>
      </CardHeader>

      <ItemGroup>
        <Item>
          <ItemContent>
            <span className="text-sm text-muted-foreground">背號</span>
          </ItemContent>
          <span className="text-sm font-medium">
            {player.number != null ? `#${player.number}` : undefined}
          </span>
        </Item>
        <Item>
          <ItemContent>
            <span className="text-sm text-muted-foreground">位置</span>
          </ItemContent>
          <span className="text-sm font-medium">{positionLabel}</span>
        </Item>
        <Item>
          <ItemContent>
            <span className="text-sm text-muted-foreground">電子郵件</span>
          </ItemContent>
          <span className="text-sm font-medium">{player.email}</span>
        </Item>
      </ItemGroup>

      <Button variant="outline" size="lg" className="w-full" onClick={onEdit}>
        <FiEdit2 />
        編輯球員
      </Button>
    </Card>
  );
}

interface PlayerInfoProps {
  teamId: string;
  playerId: string;
}

function PlayerInfoSkeleton() {
  return (
    <Card className="py-8">
      <CardHeader className="flex flex-row items-center gap-4">
        <Skeleton className="h-16 w-16 shrink-0 rounded-full" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Skeleton className="my-1 h-6 w-32" />
          <Skeleton className="h-6 w-13" />
        </div>
      </CardHeader>
      <ItemGroup>
        {[
          { label: "w-12", value: "w-16" },
          { label: "w-12", value: "w-20" },
          { label: "w-16", value: "w-36" },
        ].map((widths, i) => (
          <Item key={i} className="hover:bg-transparent">
            <ItemContent>
              <Skeleton className={`my-0.5 h-4 ${widths.label}`} />
            </ItemContent>
            <Skeleton className={`my-0.5 h-4 ${widths.value}`} />
          </Item>
        ))}
      </ItemGroup>
      <Skeleton className="h-control-lg w-full" />
    </Card>
  );
}
