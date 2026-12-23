"use client";
import { LoadingCourt } from "@/components/custom/court";
import { ServerErrorState } from "@/components/custom/error/server-error-state";
import LineupCourt from "@/components/team/lineup/court";
import { LineupPanel } from "@/components/team/lineup/panel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/use-toast";
import { useTeam, useTeamPlayers } from "@/hooks/use-data";
import { apiClient } from "@/lib/api/api-client";
import { showErrorToast } from "@/lib/api/error-toast";
import { useReplacePosition } from "@/lib/features/team/hooks/use-replace-position";
import { lineupActions } from "@/lib/features/team/lineup-slice";
import type { LineupView } from "@/lib/features/team/types";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
import { useEffect, useRef } from "react";
import { RiSaveLine } from "react-icons/ri";

function clearRemovedPlayers(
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

const Lineup = ({ teamId }: { teamId: string }) => {
  const dispatch = useAppDispatch();
  const { toast } = useToast();
  const { team, error: teamError, mutate } = useTeam(teamId);
  const {
    players,
    error: playersError,
    mutate: mutatePlayers,
  } = useTeamPlayers(teamId);

  const handleSave = async (lineups: LineupView[]) => {
    try {
      const data = await apiClient<LineupView[]>(
        `/api/teams/${teamId}/lineups`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(lineups),
        },
      );
      mutate({ ...team!, lineups: data }, false);
      return toast({
        title: "儲存成功",
        description: "已成功儲存陣容設定。",
      });
    } catch (error) {
      showErrorToast(error, toast);
    }
  };

  const { lineups, status } = useAppSelector((state) => state.lineup);
  const { hasPairedReplacePosition } = useReplacePosition();
  const storedLineups = team?.lineups;
  const initializedFrom = useRef<{ teamId: string; lineups: LineupView[] }>(
    null,
  );

  useEffect(() => {
    if (!storedLineups || !players || teamError || playersError) return;
    if (
      initializedFrom.current?.teamId === teamId &&
      initializedFrom.current.lineups === storedLineups
    )
      return;

    const rosterIds = new Set(players.map((player) => player.id));
    initializedFrom.current = { teamId, lineups: storedLineups };
    dispatch(
      lineupActions.initialize(
        storedLineups.map((lineup) => clearRemovedPlayers(lineup, rosterIds)),
      ),
    );
  }, [teamId, storedLineups, players, teamError, playersError, dispatch]);

  if (teamError || playersError)
    return (
      <ServerErrorState
        error={teamError}
        additionalError={playersError}
        onRetry={() => {
          mutate();
          mutatePlayers();
        }}
      />
    );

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
            size="lg"
            onClick={() => handleSave(lineups)}
            disabled={!status.edited || !hasPairedReplacePosition}
          >
            <RiSaveLine />
            儲存陣容
          </Button>
        </div>
      )}
    </>
  );
};

export function LineupSkeleton() {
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
        <Skeleton className="h-(--control-size-lg) w-full" />{" "}
      </div>
    </>
  );
}

export default Lineup;
