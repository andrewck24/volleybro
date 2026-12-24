"use client";
import { LoadingCourt } from "@/components/custom/court";
import { ErrorNotice } from "@/components/custom/error/error-notice";
import { MissingDataState } from "@/components/custom/error/missing-data-state";
import { ReadErrorPage } from "@/components/custom/error/read-error-page";
import { ServerErrorState } from "@/components/custom/error/server-error-state";
import { LineupCourt } from "@/components/team/lineup/court";
import { LineupPanel } from "@/components/team/lineup/panel";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/use-toast";
import { GameReason } from "@/entities/errors/reasons/game";
import { useTeam, useTeamPlayers } from "@/hooks/use-data";
import { apiClient, ApiClientError } from "@/lib/api/api-client";
import type { ErrorMessage } from "@/lib/api/error-messages";
import { resolveErrorDisplay, showErrorToast } from "@/lib/api/error-toast";
import { errorInsteadOf, isMissing } from "@/lib/api/read-error";
import { useReplacePosition } from "@/lib/features/team/hooks/use-replace-position";
import { lineupActions } from "@/lib/features/team/lineup-slice";
import type { LineupView, PlayerView } from "@/lib/features/team/types";
import { useAppDispatch, useAppSelector, useAppStore } from "@/lib/redux/hooks";
import { useEffect, useRef, useState } from "react";
import { RiSaveLine } from "react-icons/ri";

function clearRemovedPlayersFromLineup(
  lineup: LineupView,
  rosterIds: ReadonlySet<string>,
): LineupView {
  const isRemoved = (id: string | null) => id !== null && !rosterIds.has(id);
  const clearSub = (player: LineupView["starting"][number]) =>
    player.sub && isRemoved(player.sub.id)
      ? { ...player, sub: { ...player.sub, id: null } }
      : player;

  const liberos = lineup.liberos
    .filter((player) => !isRemoved(player.id))
    .map(clearSub);
  const liberoReplaceMode = Math.min(
    lineup.options.liberoReplaceMode,
    liberos.length,
  ) as LineupView["options"]["liberoReplaceMode"];

  return {
    options: { ...lineup.options, liberoReplaceMode },
    starting: lineup.starting.map((player) =>
      clearSub(isRemoved(player.id) ? { ...player, id: null } : player),
    ),
    liberos,
    substitutes: lineup.substitutes
      .filter((player) => !isRemoved(player.id))
      .map(clearSub),
  };
}

function clearRemovedPlayers(lineups: LineupView[], players: PlayerView[]) {
  const rosterIds = new Set(players.map((player) => player.id));
  return lineups.map((lineup) =>
    clearRemovedPlayersFromLineup(lineup, rosterIds),
  );
}

interface LineupProps {
  teamId: string;
  isDialog?: boolean;
}

const LineupEditor = ({ teamId, isDialog = false }: LineupProps) => {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const [staleLineupOpen, setStaleLineupOpen] = useState(false);
  const [refreshError, setRefreshError] = useState<ErrorMessage | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const active = useRef(false);
  const rosterRequest = useRef<Promise<PlayerView[]> | null>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const { toast } = useToast();
  const { team, error: teamError, mutate } = useTeam(teamId);
  const {
    players,
    error: playersError,
    mutate: mutatePlayers,
  } = useTeamPlayers(teamId);

  const handleSave = async (lineups: LineupView[]) => {
    setIsSaving(true);
    try {
      const data = await apiClient<LineupView[]>(
        `/api/teams/${teamId}/lineups`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(lineups),
        },
      );
      void mutate({ ...team!, lineups: data }, false);
      if (!active.current) return;
      const isEditedSinceSent = store.getState().lineup.lineups !== lineups;
      if (!isEditedSinceSent) dispatch(lineupActions.initialize(data));
      return toast({
        title: "儲存成功",
        description: isEditedSinceSent
          ? "已儲存送出的陣容，之後的修改尚未儲存。"
          : "已成功儲存陣容設定。",
      });
    } catch (error) {
      if (!active.current) return;
      if (
        error instanceof ApiClientError &&
        error.reason === GameReason.STALE_LINEUP
      ) {
        setStaleLineupOpen(true);
        return;
      }
      showErrorToast(error, toast);
    } finally {
      setIsSaving(false);
    }
  };

  const closeStaleLineup = () => {
    rosterRequest.current = null;
    setIsRefreshing(false);
    setRefreshError(null);
    setStaleLineupOpen(false);
  };

  const refreshRoster = async () => {
    if (rosterRequest.current) return;
    setRefreshError(null);
    setIsRefreshing(true);
    const request = apiClient<PlayerView[]>(`/api/teams/${teamId}/players`);
    rosterRequest.current = request;
    try {
      const roster = await request;
      if (rosterRequest.current !== request) return;
      const { lineups: draft } = store.getState().lineup;
      dispatch(
        lineupActions.replaceDraftLineups(clearRemovedPlayers(draft, roster)),
      );
      void mutatePlayers(roster, false);
      closeStaleLineup();
    } catch (error) {
      if (rosterRequest.current !== request) return;
      rosterRequest.current = null;
      setIsRefreshing(false);
      setRefreshError(resolveErrorDisplay(error));
    }
  };

  const { lineups, status } = useAppSelector((state) => state.lineup);
  const { hasPairedReplacePosition } = useReplacePosition();
  const storedLineups = team?.lineups;
  const initializedFrom = useRef<{ teamId: string; lineups: LineupView[] }>(
    null,
  );

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      rosterRequest.current = null;
    };
  }, []);

  useEffect(() => {
    if (!storedLineups || !players) return;
    if (
      initializedFrom.current?.teamId === teamId &&
      (initializedFrom.current.lineups === storedLineups || status.edited)
    )
      return;

    initializedFrom.current = { teamId, lineups: storedLineups };
    dispatch(
      lineupActions.initialize(clearRemovedPlayers(storedLineups, players)),
    );
  }, [teamId, storedLineups, players, status.edited, dispatch]);

  const blockingTeamError = errorInsteadOf(team, teamError);
  const blockingPlayersError = errorInsteadOf(players, playersError);
  if (blockingTeamError || blockingPlayersError) {
    const handleRetry = () => {
      mutate();
      mutatePlayers();
    };
    const isGone = [blockingTeamError, blockingPlayersError].some(isMissing);
    if (isDialog && isGone)
      return (
        <MissingDataState errors={[blockingTeamError, blockingPlayersError]} />
      );
    return isDialog ? (
      <ServerErrorState
        error={blockingTeamError}
        additionalError={blockingPlayersError}
        onRetry={handleRetry}
      />
    ) : (
      <ReadErrorPage
        errors={[blockingTeamError, blockingPlayersError]}
        onRetry={handleRetry}
        isParentMissing={
          isMissing(blockingTeamError) || isMissing(blockingPlayersError)
        }
      />
    );
  }

  if (!team || !players || !lineups.length) {
    return <LineupSkeleton />;
  }

  return (
    <>
      <LineupCourt players={players} />
      <LineupPanel
        players={players}
        hasPairedSwitchPosition={hasPairedReplacePosition}
      />
      {!status.optionMode && (
        <div className="flex w-full flex-col px-4 pt-2">
          <Button
            ref={saveButton}
            size="lg"
            onClick={() => handleSave(lineups)}
            disabled={!status.edited || !hasPairedReplacePosition}
            loading={isSaving}
          >
            <RiSaveLine />
            儲存陣容
          </Button>
        </div>
      )}
      <AlertDialog
        open={staleLineupOpen}
        onOpenChange={(open) => {
          if (!open) closeStaleLineup();
        }}
      >
        <AlertDialogContent finalFocus={saveButton}>
          <AlertDialogHeader>
            <AlertDialogTitle>球員名單已變動</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              陣容尚未儲存。更新名單後，已離隊球員的位置會空出來，其他修改會保留。
            </AlertDialogDescription>
          </AlertDialogBody>
          {refreshError && <ErrorNotice message={refreshError} />}
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <Button onClick={refreshRoster} loading={isRefreshing}>
              更新名單
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

function LineupSkeleton() {
  return (
    <>
      <LoadingCourt />

      <div className="flex w-full flex-1 flex-col items-center justify-start gap-2 overflow-x-hidden bg-card px-4 py-2">
        <Skeleton className="my-0.5 h-5 w-32" />
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-11 w-full" />
        ))}
      </div>

      <div className="flex w-full flex-col px-4 pt-2">
        <Skeleton className="h-control-lg w-full" />{" "}
      </div>
    </>
  );
}

export default function Lineup({ teamId, isDialog }: LineupProps) {
  return <LineupEditor key={teamId} teamId={teamId} isDialog={isDialog} />;
}
