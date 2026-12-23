"use client";
import { ReadErrorContext } from "@/components/custom/error/read-error-context";
import { ServerErrorState } from "@/components/custom/error/server-error-state";
import { GameHistory } from "@/components/home/game-history";
import { PullRefreshIndicator } from "@/components/layout/pull-refresh-indicator";
import { useToast } from "@/components/ui/use-toast";
import { useActiveTeamId, useGameSummaries } from "@/hooks/use-data";
import { usePullToRefresh } from "@/hooks/use-pull-to-refresh";
import { showErrorToast } from "@/lib/api/error-toast";
import { useCallback, useContext, useEffect, useRef } from "react";

const Home = () => {
  const { toast } = useToast();
  const {
    teamId,
    isLoading,
    error: teamIdError,
    mutate: mutateTeamId,
    retry: retryTeamId,
  } = useActiveTeamId();
  const { gameSummaries, mutate: mutateSummaries } = useGameSummaries(teamId);

  const mutate = useCallback(
    () => Promise.all([mutateTeamId(), ...(teamId ? [mutateSummaries()] : [])]),
    [teamId, mutateTeamId, mutateSummaries],
  );

  const readErrors = useContext(ReadErrorContext);
  useEffect(() => {
    if (teamId && teamIdError) readErrors?.report(teamIdError);
  }, [teamId, teamIdError, readErrors]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const refreshState = usePullToRefresh(containerRef, mutate, {
    onError: (err) => {
      if (gameSummaries.length) showErrorToast(err, toast);
    },
  });

  return (
    <div ref={containerRef}>
      <PullRefreshIndicator state={refreshState} />
      {!teamId && teamIdError ? (
        <ServerErrorState error={teamIdError} onRetry={() => retryTeamId()} />
      ) : (
        <GameHistory
          teamId={teamId}
          isLoading={isLoading}
          refreshError={refreshState.refreshError}
        />
      )}
    </div>
  );
};

export default Home;
