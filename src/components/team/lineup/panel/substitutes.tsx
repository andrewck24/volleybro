"use client";
import { substituteLimit } from "@/lib/features/team/lineup";
import { PanelContent } from "@/components/custom/panel";
import { PickerRow } from "@/components/custom/picker-row";
import { BenchFullNotice } from "@/components/team/bench-full-notice";
import { Button } from "@/components/ui/button";
import { CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { lineupActions } from "@/lib/features/team/lineup-slice";
import { LineupOptionMode, type PlayerView } from "@/lib/features/team/types";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
import { useId } from "react";
import { RiArrowLeftSLine, RiUserFollowLine, RiUserLine } from "react-icons/ri";

interface SubstitutesProps {
  players: PlayerView[];
  others: PlayerView[];
}

export const Substitutes = ({ players, others }: SubstitutesProps) => {
  const dispatch = useAppDispatch();
  const { lineups, status } = useAppSelector((state) => state.lineup);
  const lineup = lineups[status.lineupIndex];
  const liberoCount = lineup?.liberos.length ?? 0;
  const substituteCount = lineup?.substitutes.length ?? 0;
  const limit = substituteLimit(liberoCount);
  const isSubstituteFull = substituteCount >= limit;
  const isEditingStarting = status.editingMember.index != null;
  const isAddingBlocked = isSubstituteFull && !isEditingStarting;
  const benchFullId = useId();

  const handleSubstituteClick = (player: PlayerView, index: number) => {
    if (isEditingStarting) {
      dispatch(
        lineupActions.replaceEditingPlayer({
          id: player.id,
          list: "substitutes",
          index,
        }),
      );
    } else {
      dispatch(lineupActions.removeSubstitutePlayer(player.id));
    }
  };

  const handleOtherClick = (player: PlayerView) => {
    if (isEditingStarting) {
      dispatch(
        lineupActions.replaceEditingPlayer({
          id: player.id,
          list: "",
        }),
      );
    } else {
      dispatch(lineupActions.addSubstitutePlayer(player.id));
    }
  };

  return (
    <PanelContent>
      <CardHeader className="w-full flex-row items-center justify-start">
        <Button
          variant="glass"
          size="icon"
          onClick={() =>
            dispatch(lineupActions.setOptionMode(LineupOptionMode.PLAYERINFO))
          }
        >
          <RiArrowLeftSLine />
        </Button>
        <CardTitle>{`替補名單 (${substituteCount}/${limit})`}</CardTitle>
      </CardHeader>
      {lineup?.substitutes.map((lineupPlayer, index) => {
        const player = players.find((p) => p.id === lineupPlayer.id);
        if (!player) return null;
        return (
          <PickerRow
            key={player.id}
            icon={<RiUserFollowLine className="size-6" />}
            code={player.number}
            label={player.name}
            truncate
            onClick={() => handleSubstituteClick(player, index)}
          />
        );
      })}
      <Separator content="以上為正式比賽 12 + 2 人名單" />
      <div className="flex min-h-10 w-full flex-wrap items-center gap-x-2 px-2">
        <h3 className="text-lg font-medium text-muted-foreground">
          未入選名單
        </h3>
        {isAddingBlocked && <BenchFullNotice id={benchFullId} />}
      </div>
      {others.map((player) => {
        return (
          <PickerRow
            key={player.id}
            icon={<RiUserLine className="size-6" />}
            code={player.number}
            label={player.name}
            truncate
            disabled={isAddingBlocked}
            describedBy={isAddingBlocked ? benchFullId : undefined}
            onClick={() => handleOtherClick(player)}
          />
        );
      })}
    </PanelContent>
  );
};
