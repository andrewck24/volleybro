"use client";
import {
  MatchDetailsRows,
  TeamNamesRow,
} from "@/components/game/new/info-form";
import { RosterRow, type RosterDraft } from "@/components/game/new/roster";
import { ScoringDraftRow } from "@/components/game/settings/scoring";
import { Button } from "@/components/ui/button";
import {
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { useTeam, useTeamPlayers } from "@/hooks/use-data";
import { apiClient } from "@/lib/api/api-client";
import { showErrorToast } from "@/lib/api/error-toast";
import {
  matchLineup,
  newGameBody,
  newGameFormDefaults,
  playersInLineup,
} from "@/lib/features/game/new-game-form";
import type { TMatchInfoForm } from "@/lib/features/game/types";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useSWRConfig } from "swr";

export const NewGameForm = ({
  teamId,
  onSuccess,
}: {
  teamId: string;
  onSuccess: () => void;
}) => {
  const router = useRouter();
  const { toast } = useToast();
  const { mutate } = useSWRConfig();
  const { team, isLoading: isTeamLoading } = useTeam(teamId);
  const { players: teamPlayers, isLoading: isPlayersLoading } =
    useTeamPlayers(teamId);
  const [info, setInfo] = useState(() => newGameFormDefaults());
  const [roster, setRoster] = useState<RosterDraft>({ index: 0 });
  const [isCreating, setIsCreating] = useState(false);
  const lineup = matchLineup(
    roster.lineup ?? team?.lineups[roster.index],
    teamPlayers,
  );
  const players = playersInLineup(lineup, teamPlayers);
  const isLoading = isTeamLoading || isPlayersLoading;
  const teamName = team?.name ?? "";

  const updateInfo = (change: Partial<TMatchInfoForm>) =>
    setInfo((current) => ({ ...current, ...change }));

  const handleCreate = async () => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const game = await apiClient<{ id: string }>(`/api/games?ti=${teamId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          newGameBody({
            info,
            teamId,
            teamName,
            players,
            lineup,
          }),
        ),
      });
      await mutate(`/api/games/${game.id}`, game, false);
      onSuccess();
      router.push(`/game/${game.id}`);
    } catch (err) {
      showErrorToast(err, toast);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>新增比賽</DialogTitle>
        <DialogDescription srOnly>
          確認這場比賽的隊伍、出賽名單、規則和資訊。
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        {isLoading ? (
          <p role="status" className="text-subheadline text-muted-foreground">
            載入隊伍資料中
          </p>
        ) : (
          <fieldset disabled={isCreating} className="contents">
            <Section title="隊伍與名單">
              <TeamNamesRow
                teams={info.teams}
                teamName={teamName}
                onChange={(teams) => updateInfo({ teams })}
              />
              <RosterRow
                lineups={team?.lineups ?? []}
                value={roster}
                players={teamPlayers ?? []}
                onChange={setRoster}
              />
            </Section>
            <Section title="比賽規則">
              <ScoringDraftRow
                value={info.scoring}
                onChange={(scoring) => updateInfo({ scoring })}
              />
            </Section>
            <Section title="比賽資訊 · 選填">
              <MatchDetailsRows info={info} onChange={updateInfo} />
            </Section>
          </fieldset>
        )}
      </DialogBody>
      <DialogFooter className="px-gutter pb-2">
        <Button
          type="button"
          size="lg"
          disabled={isLoading}
          loading={isCreating}
          loadingText="建立中"
          onClick={handleCreate}
          className="w-full"
        >
          建立比賽
        </Button>
      </DialogFooter>
    </>
  );
};

const Section = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-1 pb-3">
    <h3 className="px-3 py-1 text-subheadline font-medium text-muted-foreground">
      {title}
    </h3>
    {children}
  </section>
);
