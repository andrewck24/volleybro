"use client";
import { SettingEditor } from "@/components/custom/setting-editor";
import {
  ResultBox,
  UndoButton,
  WinnerChoices,
} from "@/components/game/settings/result-parts";
import {
  ConflictQuestion,
  ResultQuestion,
} from "@/components/game/settings/setting-question";
import { type EditorControls } from "@/components/game/settings/setting-row";
import {
  deriveGameResults,
  isManuallyEnded,
  leaderOf,
  type TeamSide,
  applySetResult,
  setResultExpectation,
  type SetResultExpectation,
  type SetResultRequest,
} from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import type { ResultRoute } from "@/hooks/use-follow-result";
import { useResultCommand } from "@/hooks/use-result-command";
import {
  describeResultChange,
  getSetScores,
  getTeamNames,
  resultLabel,
  WINNER_LABELS,
  type ResultChange,
} from "@/lib/features/game/helpers";
import { useRef, useState } from "react";

const SIDES = ["home", "away"] as const;

export const SetResultEditor = ({
  gameId,
  setIndex,
  controls: { isSaving, setIsSaving, close },
  route,
  onSaved,
}: {
  gameId: string;
  setIndex: number;
  controls: EditorControls;
  route: ResultRoute;
  onSaved: () => void;
}) => {
  const { game } = useGame(gameId);
  const submitRef = useRef<HTMLButtonElement>(null);
  const [picked, setPicked] = useState<TeamSide | null>(null);
  const [pending, setPending] = useState<{
    requested: SetResultRequest;
    change: ResultChange;
  } | null>(null);
  const { conflict, send, dismiss } = useResultCommand<
    SetResultExpectation,
    SetResultRequest
  >({
    gameId,
    url: `/api/games/${gameId}/sets/result?si=${setIndex}`,
    expectationOf: (game) => setResultExpectation(game, setIndex),
    route,
    onSavingChange: setIsSaving,
    onSettled: () => setPending(null),
    onSaved: () => {
      close();
      onSaved();
    },
  });
  const set = game?.sets[setIndex];
  if (!game || !set) return null;

  const saved = deriveGameResults(game).sets[setIndex] ?? null;
  const { home, away } = getSetScores(game, setIndex);
  const leader = leaderOf({ home, away });
  const choice = picked ?? saved?.winner ?? (leader === "draw" ? null : leader);
  const isPreview = choice !== null && choice !== saved?.winner;
  const teams = getTeamNames(game);
  const isHandMarked = !isPreview && isManuallyEnded(saved);
  const name = `第 ${setIndex + 1} 局`;
  const title = saved ? "本局結果" : "結束本局";
  const undone = isManuallyEnded(saved)
    ? deriveGameResults(applySetResult(game, setIndex, null)).sets[setIndex]
    : null;

  const request = (requested: SetResultRequest) =>
    setPending({
      requested,
      change: describeResultChange(
        game,
        applySetResult(game, setIndex, requested),
        { setIndex },
      ),
    });

  return (
    <SettingEditor
      title={title}
      description={`${name}的勝負`}
      isValid={choice !== null}
      isSaving={isSaving && !pending}
      submitRef={submitRef}
      onSubmit={() => (isPreview || !saved ? request(choice) : close())}
    >
      <div className="flex flex-col gap-4">
        <ResultBox
          label={`${name} · ${home}：${away}${isHandMarked ? "（手動）" : ""}`}
          winner={choice}
          teams={teams}
          isPreview={isPreview}
        />
        <p className="font-semibold">
          {saved ? "更改結果" : "我方這一局的結果"}
        </p>
        <WinnerChoices
          label="本局勝負"
          options={SIDES}
          value={choice}
          onChange={setPicked}
        />
        <p className="text-subheadline text-muted-foreground">
          {choice === null ? "比分相同，請選擇勝負。" : "已記錄的球都會保留。"}
        </p>
        {isManuallyEnded(saved) && (
          <UndoButton
            label={undone ? "改回依比分判定" : `恢復本局`}
            hint={
              undone
                ? `改由比分決定勝負，${home}：${away} 判定由${teams[undone.winner]}獲勝。`
                : `這一局會回到進行中，從 ${home}：${away} 繼續記錄。`
            }
            onClick={() => request(null)}
          />
        )}
      </div>
      {pending && (
        <ResultQuestion
          change={pending.change}
          isLoading={isSaving}
          teams={teams}
          returnFocusTo={submitRef}
          onCancel={() => setPending(null)}
          onConfirm={() => void send(pending.requested, pending.change)}
        />
      )}
      {conflict && (
        <ConflictQuestion
          setting="本局結果"
          current={resultLabel(
            deriveGameResults(conflict.current).sets[setIndex] ?? null,
          )}
          requested={
            conflict.requested === null
              ? `恢復${name}`
              : WINNER_LABELS[conflict.requested]
          }
          returnFocusTo={submitRef}
          onCancel={() => {
            setPicked(null);
            dismiss();
          }}
          onConfirm={() => {
            dismiss();
            request(conflict.requested);
          }}
        />
      )}
    </SettingEditor>
  );
};
