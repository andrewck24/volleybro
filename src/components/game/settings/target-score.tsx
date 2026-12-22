"use client";
import {
  PointsField,
  usePointsDraft,
} from "@/components/game/settings/points-field";
import {
  SettingEditor,
  SettingRow,
  type EditorControls,
} from "@/components/game/settings/setting-row";
import {
  ConflictQuestion,
  getTeamNames,
  ResultQuestion,
} from "@/components/game/settings/setting-question";
import { deriveGameResults } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import { getSetScores, withTargetScore } from "@/lib/features/game/helpers";
import { useSettingChange } from "@/lib/features/game/hooks/use-setting-change";
import type { GameView } from "@/lib/features/game/types";
import { useRef } from "react";

const LABEL = "目標分數";
const RULE = "先達到目標分數且領先 2 分的一方贏得這一局。";

const titleOf = (setIndex: number) => `第 ${setIndex + 1} 局${LABEL}`;

export const TargetScoreDraftRow = ({
  setIndex,
  value,
  onChange,
}: {
  setIndex: number;
  value: number;
  onChange: (value: number) => void;
}) => (
  <SettingRow label={LABEL} value={`${value} 分`}>
    {({ close }) => (
      <DraftEditor
        setIndex={setIndex}
        value={value}
        onDone={(points) => {
          onChange(points);
          close();
        }}
      />
    )}
  </SettingRow>
);

const DraftEditor = ({
  setIndex,
  value,
  onDone,
}: {
  setIndex: number;
  value: number;
  onDone: (points: number) => void;
}) => {
  const points = usePointsDraft(value);

  return (
    <SettingEditor
      title={titleOf(setIndex)}
      description={RULE}
      isValid={points.value !== null}
      onSubmit={() => onDone(points.value!)}
    >
      <PointsField label={LABEL} points={points} />
      <Rule />
    </SettingEditor>
  );
};

export const TargetScoreRow = ({
  gameId,
  setIndex,
  onSavedChange,
}: {
  gameId: string;
  setIndex: number;
  onSavedChange: (isSaved: boolean) => void;
}) => {
  const { game } = useGame(gameId);
  const stored = game?.sets[setIndex]?.targetScore ?? null;

  return (
    <SettingRow
      label={LABEL}
      value={stored === null ? "尚未設定" : `${stored} 分`}
      onOpen={() => onSavedChange(false)}
    >
      {(controls) => (
        <SavedEditor
          gameId={gameId}
          setIndex={setIndex}
          stored={stored}
          controls={controls}
          onSaved={() => onSavedChange(true)}
        />
      )}
    </SettingRow>
  );
};

const SavedEditor = ({
  gameId,
  setIndex,
  stored,
  controls: { isSaving, setIsSaving, close },
  onSaved,
}: {
  gameId: string;
  setIndex: number;
  stored: number | null;
  controls: EditorControls;
  onSaved: () => void;
}) => {
  const { game } = useGame(gameId);
  const submitRef = useRef<HTMLButtonElement>(null);
  const points = usePointsDraft(stored);
  const { question, submit, send, dismiss } = useSettingChange<number>({
    gameId,
    url: `/api/games/${gameId}/sets/target?si=${setIndex}`,
    stored,
    conflictReason: "TARGET_SCORE_CHANGED",
    apply: (game, value) => withTargetScore(game, setIndex, value),
    onSavingChange: setIsSaving,
    onSaved: () => {
      close();
      onSaved();
    },
  });
  const warning =
    game && points.value !== null && endingOf(game, setIndex, points.value);

  return (
    <SettingEditor
      title={titleOf(setIndex)}
      description={RULE}
      isValid={points.value !== null}
      isSaving={isSaving}
      submitRef={submitRef}
      onSubmit={() => submit(points.value!)}
    >
      <PointsField label={LABEL} points={points} />
      <p
        role="status"
        className="rounded-md border-l-4 border-destructive bg-secondary px-3 py-2.5 text-subheadline empty:hidden"
      >
        {warning}
      </p>
      <Rule />
      {question?.kind === "result" && (
        <ResultQuestion
          change={question.change}
          teams={getTeamNames(game)}
          returnFocusTo={submitRef}
          onCancel={dismiss}
          onConfirm={() => {
            dismiss();
            void send(question.requested);
          }}
        />
      )}
      {question?.kind === "conflict" && (
        <ConflictQuestion
          setting={LABEL}
          current={`${question.current} 分`}
          requested={`${question.requested} 分`}
          returnFocusTo={submitRef}
          onCancel={() => {
            points.reset(question.current);
            dismiss();
          }}
          onConfirm={() => {
            dismiss();
            submit(question.requested);
          }}
        />
      )}
    </SettingEditor>
  );
};

const Rule = () => (
  <p className="text-subheadline text-muted-foreground">{RULE}</p>
);

const endingOf = (game: GameView, setIndex: number, targetScore: number) => {
  const before = deriveGameResults(game);
  const after = deriveGameResults(withTargetScore(game, setIndex, targetScore));
  const win = after.sets[setIndex];
  if (before.sets[setIndex] !== null || win == null) return null;

  const { home, away } = getSetScores(game, setIndex);
  const teams = getTeamNames(game);
  const ending = `目前比分 ${home}：${away}。改成 ${targetScore} 分後，這一局會立即結束，由${win ? teams.home : teams.away}獲勝。`;
  return before.win === null && after.win !== null
    ? `${ending}整場比賽也會結束。`
    : ending;
};
