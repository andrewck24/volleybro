"use client";
import {
  ResultBox,
  UndoButton,
  WINNER_LABELS,
  WinnerChoices,
} from "@/components/game/settings/result-parts";
import {
  ConflictQuestion,
  ResultQuestion,
} from "@/components/game/settings/setting-question";
import {
  SettingEditor,
  type EditorControls,
} from "@/components/game/settings/setting-row";
import {
  deriveGameResults,
  isEndedByHand,
  leaderOf,
  type SetResult,
  type SetWinner,
} from "@/entities/game";
import {
  applySetResult,
  setResultExpectation,
  type SetResultExpectation,
  type SetResultRequest,
} from "@/entities/result-command";
import { useGame } from "@/hooks/use-data";
import { useResultCommand } from "@/hooks/use-result-command";
import { getSetScores, getTeamNames } from "@/lib/features/game/helpers";
import { describeResultCommand } from "@/lib/features/game/helpers/result-command.helper";
import { useRef, useState } from "react";

const SIDES = ["home", "away"] as const;

export const setResultLabel = (result: SetResult | null) =>
  result
    ? `${WINNER_LABELS[result.winner]}${isEndedByHand(result) ? "（手動）" : ""}`
    : "進行中";

export const SetResultEditor = ({
  gameId,
  setIndex,
  controls: { isSaving, setIsSaving, close },
  onSaved,
}: {
  gameId: string;
  setIndex: number;
  controls: EditorControls;
  onSaved: () => void;
}) => {
  const { game } = useGame(gameId);
  const submitRef = useRef<HTMLButtonElement>(null);
  const [picked, setPicked] = useState<SetWinner | null>(null);
  const [pending, setPending] = useState<{
    requested: SetResultRequest;
  } | null>(null);
  const { conflict, send, dismiss } = useResultCommand<
    SetResultExpectation,
    SetResultRequest
  >({
    gameId,
    url: `/api/games/${gameId}/sets/result?si=${setIndex}`,
    expectationOf: (game) => setResultExpectation(game, setIndex),
    onSavingChange: setIsSaving,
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
  const isHandMarked = !isPreview && isEndedByHand(saved);
  const name = `第 ${setIndex + 1} 局`;
  const title = saved ? "本局結果" : "結束本局";
  const undone = isEndedByHand(saved)
    ? deriveGameResults(applySetResult(game, setIndex, null)).sets[setIndex]
    : null;

  const request = (requested: SetResultRequest) => setPending({ requested });

  return (
    <SettingEditor
      title={title}
      description={`${name}的勝負`}
      isValid={choice !== null}
      isSaving={isSaving}
      submitRef={submitRef}
      onSubmit={() => (isPreview || !saved ? request(choice) : close())}
    >
      <div className="flex flex-col gap-4">
        <ResultBox
          label={`${name} · ${home}：${away}${isHandMarked ? " · 手動" : ""}`}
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
        {isEndedByHand(saved) && (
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
          change={describeResultCommand(
            game,
            applySetResult(game, setIndex, pending.requested),
            { setIndex },
          )}
          teams={teams}
          returnFocusTo={submitRef}
          onCancel={() => setPending(null)}
          onConfirm={() => {
            setPending(null);
            void send(pending.requested);
          }}
        />
      )}
      {conflict && (
        <ConflictQuestion
          setting="本局結果"
          current={setResultLabel(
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
