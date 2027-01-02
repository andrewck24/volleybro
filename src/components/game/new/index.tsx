"use client";
import { LargeDrawerContent } from "@/components/game/large-drawer";
import { DraftQuestion } from "@/components/game/new/draft-question";
import {
  MatchDetailsRows,
  TeamNamesRow,
} from "@/components/game/settings/info-form";
import { RosterRow, type RosterDraft } from "@/components/game/new/roster";
import { SettingsSection } from "@/components/game/settings";
import { FormatDraftRow } from "@/components/game/settings/format";
import { Button } from "@/components/ui/button";
import {
  DialogBody,
  DialogCloseButton,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerHandle,
  DrawerKeyboardProvider,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { useToast } from "@/components/ui/use-toast";
import {
  useRefreshGameSummaries,
  useTeam,
  useTeamPlayers,
} from "@/hooks/use-data";
import { useMatchNavigation } from "@/hooks/use-match-navigation";
import { apiClient } from "@/lib/api/api-client";
import { showErrorToast } from "@/lib/api/error-toast";
import {
  matchLineup,
  newGameBody,
  newGameFormDefaults,
  playersInLineup,
} from "@/lib/features/game/new-game-form";
import type { TMatchInfoForm } from "@/lib/features/game/types";
import { useState, type ComponentProps, type ReactElement } from "react";
import { useSWRConfig } from "swr";

export const NewGameForm = ({
  teamId,
  trigger,
}: {
  teamId?: string;
  trigger: ReactElement;
}) => {
  const { openOverview } = useMatchNavigation();
  const { toast } = useToast();
  const { mutate } = useSWRConfig();
  const refreshGameSummaries = useRefreshGameSummaries();
  const [isOpen, setIsOpen] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const activeTeamId = isOpen ? (teamId ?? "") : "";
  const { team, isLoading: isTeamLoading } = useTeam(activeTeamId);
  const { players: teamPlayers, isLoading: isPlayersLoading } =
    useTeamPlayers(activeTeamId);
  const [initial, setInitial] = useState(newGameFormDefaults);
  const [info, setInfo] = useState(initial);
  const [roster, setRoster] = useState<RosterDraft>({ index: 0 });
  const [isCreating, setIsCreating] = useState(false);
  const lineup = matchLineup(
    roster.lineup ?? team?.lineups[roster.index],
    teamPlayers,
  );
  const players = playersInLineup(lineup, teamPlayers);
  const isLoading = isTeamLoading || isPlayersLoading;
  const teamName = team?.name ?? "";

  const handleOpenChange: NonNullable<
    ComponentProps<typeof Drawer>["onOpenChange"]
  > = (open, details) => {
    if (open) {
      const defaults = newGameFormDefaults();
      setInitial(defaults);
      setInfo(defaults);
      setRoster({ index: 0 });
    } else {
      if (isCreating) {
        details.cancel();
        return;
      }
      const isDirty =
        roster.index !== 0 ||
        roster.lineup !== undefined ||
        JSON.stringify(initial) !== JSON.stringify(info);
      if (details.reason !== "close-watcher" && isDirty) {
        details.cancel();
        setIsAsking(true);
        return;
      }
    }
    setIsOpen(open);
  };

  const updateInfo = (change: Partial<TMatchInfoForm>) =>
    setInfo((current) => ({ ...current, ...change }));

  const handleCreate = async () => {
    if (!teamId || isCreating) return;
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
            teamNickname: team?.nickname,
            players,
            lineup,
          }),
        ),
      });
      await mutate(`/api/games/${game.id}`, game, false);
      void refreshGameSummaries(teamId);
      setIsOpen(false);
      openOverview(game.id);
    } catch (err) {
      showErrorToast(err, toast);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Drawer open={isOpen} onOpenChange={handleOpenChange}>
      <DrawerTrigger disabled={!teamId} render={trigger} />
      <DrawerKeyboardProvider>
        <LargeDrawerContent className="max-w-page">
          <DrawerHandle />
          <DialogHeader leading={<DialogCloseButton disabled={isCreating} />}>
            <DialogTitle>新增比賽</DialogTitle>
            <DialogDescription srOnly>
              確認這場比賽的隊伍、出賽名單、規則和資訊。
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {isLoading ? (
              <p
                role="status"
                className="text-subheadline text-muted-foreground"
              >
                載入隊伍資料中
              </p>
            ) : (
              <fieldset disabled={isCreating} className="contents">
                <SettingsSection title="隊伍與名單">
                  <TeamNamesRow
                    teams={info.teams}
                    teamName={teamName}
                    teamNickname={team?.nickname}
                    onChange={(teams) => updateInfo({ teams })}
                  />
                  <RosterRow
                    lineups={team?.lineups ?? []}
                    value={roster}
                    players={teamPlayers ?? []}
                    onChange={setRoster}
                  />
                </SettingsSection>
                <SettingsSection title="比賽規則">
                  <FormatDraftRow
                    value={info.format}
                    onChange={(format) => updateInfo({ format })}
                  />
                </SettingsSection>
                <SettingsSection title="比賽資訊 · 選填">
                  <MatchDetailsRows info={info} onChange={updateInfo} />
                </SettingsSection>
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
          <DraftQuestion
            open={isAsking}
            title="要捨棄尚未建立的比賽嗎？"
            description="已填寫的比賽資料與出賽名單變更會清除。"
            action="捨棄比賽"
            onCancel={() => setIsAsking(false)}
            onConfirm={() => {
              setIsAsking(false);
              setIsOpen(false);
            }}
          />
        </LargeDrawerContent>
      </DrawerKeyboardProvider>
    </Drawer>
  );
};
