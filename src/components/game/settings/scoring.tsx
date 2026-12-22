"use client";
import { Choice, ChoiceGroup } from "@/components/game/settings/choice-group";
import {
  PointsField,
  usePointsDraft,
} from "@/components/game/settings/points-field";
import {
  ConflictQuestion,
  getTeamNames,
  ResultQuestion,
} from "@/components/game/settings/setting-question";
import {
  SettingEditor,
  SettingRow,
  type EditorControls,
} from "@/components/game/settings/setting-row";
import { isSetCountBelowStarted, NEW_MATCH_SCORING } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import {
  scoringOf,
  withScoring,
  type Scoring,
} from "@/lib/features/game/helpers";
import { useSettingChange } from "@/lib/features/game/hooks/use-setting-change";
import type { GameView, TMatchInfoForm } from "@/lib/features/game/types";
import { useRef, useState } from "react";

const LABEL = "賽制";
const DESCRIPTION = "這場比賽的局數與新一局的目標分數";

type ChosenScoring = TMatchInfoForm["scoring"];
type SetCount = ChosenScoring["setCount"];

const FORMATS: { setCount: SetCount; name: string; rule: string }[] = [
  { setCount: 3, name: "BO3", rule: "三戰兩勝，第 3 局是決勝局。" },
  { setCount: 5, name: "BO5", rule: "五戰三勝，第 5 局是決勝局。" },
  { setCount: 1, name: "單局", rule: "只打一局，沒有決勝局。" },
];

const formatOf = ({ setCount }: { setCount: number | undefined }) =>
  FORMATS.find((format) => format.setCount === setCount);

const describe = (scoring: Scoring) => {
  const { setCount, targetScore, decidingSetPoints } = scoring;
  return [
    formatOf(scoring)?.name ?? `${setCount} 局`,
    `每局 ${targetScore ?? NEW_MATCH_SCORING.targetScore} 分`,
    ...(setCount > 1 ? [`決勝局 ${decidingSetPoints} 分`] : []),
  ].join(" · ");
};

const useScoringDraft = (initial: Scoring) => {
  const [setCount, setSetCount] = useState(formatOf(initial)?.setCount);
  const target = usePointsDraft(
    initial.targetScore ?? NEW_MATCH_SCORING.targetScore,
  );
  const deciding = usePointsDraft(initial.decidingSetPoints);
  const decidingSetPoints =
    setCount === 1
      ? (deciding.value ?? NEW_MATCH_SCORING.decidingSetPoints)
      : deciding.value;
  const value: ChosenScoring | null =
    setCount !== undefined &&
    target.value !== null &&
    decidingSetPoints !== null
      ? { setCount, targetScore: target.value, decidingSetPoints }
      : null;

  const reset = (scoring: Scoring) => {
    setSetCount(formatOf(scoring)?.setCount);
    target.reset(scoring.targetScore ?? NEW_MATCH_SCORING.targetScore);
    deciding.reset(scoring.decidingSetPoints);
  };

  return { setCount, setSetCount, target, deciding, value, reset };
};

const ScoringFields = ({
  startedSets,
  draft: { setCount, setSetCount, target, deciding },
}: {
  startedSets: number;
  draft: ReturnType<typeof useScoringDraft>;
}) => {
  const chosen = formatOf({ setCount });

  return (
    <>
      <ChoiceGroup aria-label={LABEL}>
        {FORMATS.map((format) => (
          <Choice
            key={format.setCount}
            isChosen={format === chosen}
            disabledReason={
              isSetCountBelowStarted(format.setCount, startedSets)
                ? `已開始第 ${startedSets} 局`
                : undefined
            }
            onClick={() => setSetCount(format.setCount)}
            className="last:col-span-2"
          >
            {format.name}
          </Choice>
        ))}
      </ChoiceGroup>
      <Hint>{chosen?.rule}</Hint>
      <FieldTitle>每局目標分數</FieldTitle>
      <PointsField label="每局目標分數" points={target} />
      <Hint>只影響之後新增的局。</Hint>
      {setCount !== 1 && (
        <>
          <FieldTitle>決勝局目標分數</FieldTitle>
          <PointsField label="決勝局目標分數" points={deciding} />
        </>
      )}
    </>
  );
};

const FieldTitle = ({ children }: { children: string }) => (
  <h3 className="pt-3 text-body-list font-medium">{children}</h3>
);

const Hint = ({ children }: { children?: string }) => (
  <p className="text-subheadline text-muted-foreground">{children}</p>
);

export const ScoringDraftRow = ({
  value,
  onChange,
}: {
  value: ChosenScoring;
  onChange: (value: ChosenScoring) => void;
}) => (
  <SettingRow label={LABEL} value={describe(value)}>
    {({ close }) => (
      <DraftEditor
        value={value}
        onDone={(scoring) => {
          onChange(scoring);
          close();
        }}
      />
    )}
  </SettingRow>
);

const DraftEditor = ({
  value,
  onDone,
}: {
  value: ChosenScoring;
  onDone: (value: ChosenScoring) => void;
}) => {
  const draft = useScoringDraft(value);

  return (
    <SettingEditor
      title={LABEL}
      description={DESCRIPTION}
      isValid={draft.value !== null}
      onSubmit={() => onDone(draft.value!)}
    >
      <ScoringFields startedSets={0} draft={draft} />
    </SettingEditor>
  );
};

export const ScoringRow = ({
  game,
  onSavedChange,
}: {
  game: GameView;
  onSavedChange: (isSaved: boolean) => void;
}) => (
  <SettingRow
    label={LABEL}
    value={describe(scoringOf(game))}
    onOpen={() => onSavedChange(false)}
  >
    {(controls) => (
      <SavedEditor
        gameId={game.id}
        stored={scoringOf(game)}
        controls={controls}
        onSaved={() => onSavedChange(true)}
      />
    )}
  </SettingRow>
);

const SavedEditor = ({
  gameId,
  stored,
  controls: { isSaving, setIsSaving, close },
  onSaved,
}: {
  gameId: string;
  stored: Scoring;
  controls: EditorControls;
  onSaved: () => void;
}) => {
  const { game } = useGame(gameId);
  const submitRef = useRef<HTMLButtonElement>(null);
  const draft = useScoringDraft(stored);
  const { question, submit, send, dismiss } = useSettingChange<Scoring>({
    gameId,
    url: `/api/games/${gameId}/scoring`,
    stored,
    conflictReason: "SCORING_CHANGED",
    apply: withScoring,
    onSavingChange: setIsSaving,
    onSaved: () => {
      close();
      onSaved();
    },
  });

  return (
    <SettingEditor
      title={LABEL}
      description={DESCRIPTION}
      isValid={draft.value !== null}
      isSaving={isSaving}
      submitRef={submitRef}
      onSubmit={() => submit(draft.value!)}
    >
      <ScoringFields startedSets={game?.sets.length ?? 0} draft={draft} />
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
          current={describe(question.current)}
          requested={describe(question.requested)}
          returnFocusTo={submitRef}
          onCancel={() => {
            draft.reset(question.current);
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
