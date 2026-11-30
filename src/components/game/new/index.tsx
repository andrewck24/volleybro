"use client";
import { MatchInfo } from "@/components/game/match";
import { MatchInfoForm } from "@/components/game/new/info-form";
import {
  newGameBody,
  newGameFormDefaults,
} from "@/lib/features/game/new-game-form";
import { PlayersList } from "@/components/game/new/players-list";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardBtnGroup,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  SegmentedPicker,
  SegmentedPickerItem,
} from "@/components/ui/segmented-picker";
import { useToast } from "@/components/ui/use-toast";
import { useTeam, useTeamPlayers } from "@/hooks/use-data";
import { apiClient } from "@/lib/api/api-client";
import { showErrorToast } from "@/lib/api/error-toast";
import type {
  LineupListPlayer,
  TMatchInfoForm,
} from "@/lib/features/game/types";
import type { LineupList } from "@/lib/features/team/types";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { RiArrowLeftSLine, RiArrowRightLine } from "react-icons/ri";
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
  const [view, setView] = useState("");
  const { mutate } = useSWRConfig();
  const { team, isLoading: isTeamLoading } = useTeam(teamId);
  const { players: teamPlayers, isLoading: isPlayersLoading } =
    useTeamPlayers(teamId);

  const [lineupIndex, setLineupIndex] = useState(0);
  const handleViewChange = (view: string) => {
    if (!document.startViewTransition) return setView(view);
    document.startViewTransition(() => setView(view));
  };

  const [edited, setInfo] = useState<TMatchInfoForm>();
  const defaults = useMemo(() => newGameFormDefaults(team?.name), [team?.name]);
  const info = edited ?? defaults;

  const getPlayerData = (list: LineupList): LineupListPlayer[] => {
    if (!team || !teamPlayers) return [];
    const lineup = team.lineups[lineupIndex];
    if (!lineup) return [];
    return (lineup[list] as { id: string }[]).map((player) => {
      const member = teamPlayers.find((p) => p.id === player.id);
      return {
        id: member?.id ?? "",
        name: member?.name ?? "",
        number: member?.number ?? 0,
        list,
      };
    });
  };

  const players = getPlayerData("starting")
    .concat(getPlayerData("liberos"), getPlayerData("substitutes"))
    .filter((player) => player.id)
    .sort((a, b) => a.number - b.number);

  const [isCreating, setIsCreating] = useState(false);

  const createGame = async () => {
    setIsCreating(true);
    try {
      const game = await apiClient<{ id: string }>(`/api/games?ti=${teamId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          newGameBody({
            info,
            teamId,
            players,
            lineup: team?.lineups[lineupIndex],
          }),
        ),
      });

      mutate(`/api/games/${game.id}`, game, false);
      onSuccess();
      return router.push(`/game/${game.id}`);
    } catch (err) {
      showErrorToast(err, toast);
    } finally {
      setIsCreating(false);
    }
  };

  if (isTeamLoading || isPlayersLoading) {
    return (
      <>
        <DialogHeader>
          <DialogTitle className="h-5 w-25 animate-pulse rounded-md bg-muted" />
        </DialogHeader>
        <DialogBody>
          <DialogDescription className="h-5 w-60 animate-pulse rounded-md bg-muted" />
        </DialogBody>
      </>
    );
  }

  return (
    <>
      {!view ? (
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            createGame();
          }}
        >
          <DialogHeader>
            <DialogTitle>新增賽事紀錄</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <DialogDescription>
              編輯賽事基本資訊、確認陣容後點選「創建賽事紀錄」。
            </DialogDescription>
            <Card className="px-0 shadow-none">
              <CardHeader>
                <CardTitle className="text-lg leading-0">
                  1. 編輯賽事資訊
                </CardTitle>
              </CardHeader>
              <MatchInfo info={info} onClick={() => handleViewChange("form")} />
              <CardHeader>
                <CardTitle className="pt-2 text-lg leading-0">
                  2. 確認出賽名單
                </CardTitle>
              </CardHeader>
              <CardHeader>
                <CardTitle className="flex-wrap">
                  陣容配置 {lineupIndex + 1}
                  <CardBtnGroup>
                    <SegmentedPicker
                      label="陣容配置"
                      value={String(lineupIndex)}
                      onValueChange={(v) => setLineupIndex(Number(v))}
                    >
                      {team?.lineups.map((_, index) => (
                        <SegmentedPickerItem key={index} value={String(index)}>
                          {index + 1}
                        </SegmentedPickerItem>
                      ))}
                    </SegmentedPicker>
                  </CardBtnGroup>
                </CardTitle>
              </CardHeader>
              <PlayersList players={players} />
            </Card>
          </DialogBody>
          <DialogFooter>
            <Button
              type="submit"
              size="lg"
              loading={isCreating}
              loadingText="建立中"
            >
              創建賽事紀錄
              <RiArrowRightLine />
            </Button>
          </DialogFooter>
        </form>
      ) : (
        <>
          <DialogHeader
            leading={
              <Button
                type="button"
                variant="glass"
                size="icon"
                onClick={() => handleViewChange("")}
              >
                <RiArrowLeftSLine />
                <span className="sr-only">返回</span>
              </Button>
            }
          >
            <DialogTitle>編輯賽事資訊</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <DialogDescription>
              輸入賽事、隊伍等資訊，稍後仍可以在「賽事紀錄頁面」中修改。
            </DialogDescription>
            <MatchInfoForm
              info={info}
              setInfo={setInfo}
              handleViewChange={handleViewChange}
            />
          </DialogBody>
        </>
      )}
    </>
  );
};
