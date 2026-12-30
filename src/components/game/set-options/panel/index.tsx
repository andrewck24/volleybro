"use client";
import { Panel } from "@/components/custom/panel";
import { Options } from "@/components/game/set-options/panel/options";
import { Substitutes } from "@/components/game/set-options/panel/substitutes";
import {
  TargetScoreDraftRow,
  TargetScoreRow,
} from "@/components/game/settings/target-score";
import { PlayerInfo } from "@/components/team/lineup/panel/player-info";
import { Positions } from "@/components/team/lineup/panel/positions";
import {
  NEW_PLAYING_FORMAT,
  newSetTargetScore,
  newSetConfirmation,
} from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import type { ResultRoute } from "@/hooks/use-follow-result";
import { getSetOptions } from "@/lib/features/game/helpers";
import {
  SetOptionsFormSchema,
  type SetOptionsFormValues,
} from "@/lib/features/game/types";
import { LineupOptionMode } from "@/lib/features/team/types";
import { useAppSelector } from "@/lib/redux/hooks";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

export const SetOptionsPanel = ({
  gameId,
  setIndex,
  isNewSet,
  route,
  onSaved,
  onSavingChange,
}: {
  gameId: string;
  setIndex: number;
  isNewSet: boolean;
  route?: ResultRoute;
  onSaved: () => void;
  onSavingChange?: (isSaving: boolean) => void;
}) => {
  const { game, savedGame } = useGame(gameId);
  const [draftTargetScore, setDraftTargetScore] = useState<number | null>(null);
  const targetScore =
    draftTargetScore ??
    newSetTargetScore(game?.info.format ?? NEW_PLAYING_FORMAT, setIndex);
  const { optionMode } = useAppSelector((state) => state.lineup.status);
  const [confirmed, setConfirmed] = useState(
    () => savedGame && newSetConfirmation(savedGame),
  );
  const [defaultValues] = useState(() =>
    getSetOptions(
      game,
      setIndex,
      new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
    ),
  );
  const form = useForm<SetOptionsFormValues>({
    resolver: zodResolver(SetOptionsFormSchema),
    defaultValues,
  });

  return (
    <Panel className="-mx-1 w-auto px-1">
      {optionMode === LineupOptionMode.PLAYERINFO ? (
        <PlayerInfo players={game?.teams.home.players ?? []} />
      ) : optionMode === LineupOptionMode.SUBSTITUTES ? (
        <Substitutes gameId={gameId} />
      ) : optionMode === LineupOptionMode.POSITIONS ? (
        <Positions />
      ) : (
        <Options
          form={form}
          gameId={gameId}
          setIndex={setIndex}
          newSetTargetScore={isNewSet ? targetScore : null}
          confirmed={confirmed}
          onConfirmedChange={setConfirmed}
          onSavingChange={onSavingChange}
          targetScoreRow={
            isNewSet ? (
              <TargetScoreDraftRow
                setIndex={setIndex}
                value={targetScore}
                onChange={setDraftTargetScore}
              />
            ) : (
              <TargetScoreRow
                gameId={gameId}
                setIndex={setIndex}
                route={route}
                onSaved={onSaved}
              />
            )
          }
        />
      )}
    </Panel>
  );
};
