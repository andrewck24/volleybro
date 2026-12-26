"use client";
import { ReadErrorPage } from "@/components/custom/error/read-error-page";
import { PullRefreshIndicator } from "@/components/layout/pull-refresh-indicator";
import TeamHero from "@/components/team/hero";
import TeamInfo from "@/components/team/info";
import TeamPlayers from "@/components/team/players";
import { EditTeamWindow } from "@/components/team/windows/edit-team-window";
import { LineupWindow } from "@/components/team/windows/lineup-window";
import { NewPlayerWindow } from "@/components/team/windows/new-player-window";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { useTeam, useTeamPlayers } from "@/hooks/use-data";
import { usePageWindow } from "@/hooks/use-page-window";
import { usePullToRefresh } from "@/hooks/use-pull-to-refresh";
import { showErrorToast } from "@/lib/api/error-toast";
import { errorInsteadOf } from "@/lib/api/read-error";
import { useCallback, useRef } from "react";

const Team = ({ teamId, tab }: { teamId: string; tab: string }) => {
  const { toast } = useToast();
  const defaultTab = tab || "players";
  const { team, error, mutate: mutateTeam } = useTeam(teamId);
  const { error: playersError, mutate: mutatePlayers } = useTeamPlayers(teamId);
  const mutate = useCallback(
    () => Promise.all([mutateTeam(), mutatePlayers()]),
    [mutateTeam, mutatePlayers],
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const refreshState = usePullToRefresh(containerRef, mutate, {
    onError: (err) => showErrorToast(err, toast),
  });

  const editWindow = usePageWindow();
  const lineupWindow = usePageWindow();
  const newPlayerWindow = usePageWindow();

  const readError = errorInsteadOf(team, error);

  return (
    <div ref={containerRef} className="flex flex-col">
      <PullRefreshIndicator state={refreshState} />
      {readError ? (
        <ReadErrorPage
          errors={[readError, playersError]}
          onRetry={() => mutate()}
        />
      ) : (
        <>
          <TeamHero teamId={teamId} />
          <Tabs defaultValue={defaultTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="players">成員</TabsTrigger>
              <TabsTrigger value="about">關於</TabsTrigger>
            </TabsList>
            <TabsContent value="players">
              <TeamPlayers
                teamId={teamId}
                onEditLineup={lineupWindow.open}
                onAddPlayer={newPlayerWindow.open}
              />
            </TabsContent>
            <TabsContent value="about">
              <TeamInfo teamId={teamId} onEdit={editWindow.open} />
            </TabsContent>
          </Tabs>
        </>
      )}
      {editWindow.isOpen && (
        <EditTeamWindow teamId={teamId} onClose={editWindow.close} />
      )}
      {lineupWindow.isOpen && (
        <LineupWindow teamId={teamId} onClose={lineupWindow.close} />
      )}
      {newPlayerWindow.isOpen && (
        <NewPlayerWindow teamId={teamId} onClose={newPlayerWindow.close} />
      )}
    </div>
  );
};

export default Team;
