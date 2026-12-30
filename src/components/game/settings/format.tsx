"use client";
import { SettingEditor } from "@/components/custom/setting-editor";
import { Choice, ChoiceGroup } from "@/components/game/settings/choice-group";
import { PointsField } from "@/components/game/settings/points-field";
import { SettingQuestion } from "@/components/game/settings/setting-question";
import {
  SettingRow,
  type EditorControls,
} from "@/components/game/settings/setting-row";
import { isMaxSetsBelowStarted, NEW_PLAYING_FORMAT } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import type { ResultRoute } from "@/hooks/use-follow-result";
import {
  matchFormatOf,
  MATCH_FORMATS,
  useFormatDraft,
  type ChosenFormat,
} from "@/hooks/use-format-draft";
import { useSettingChange } from "@/hooks/use-setting-change";
import { formatOf, withFormat, type Format } from "@/lib/features/game/helpers";
import type { GameView } from "@/lib/features/game/types";
import { useRef } from "react";

const LABEL = "賽制";
const DESCRIPTION = "這場比賽的局數與新一局的目標分數";

const describe = (format: Format) => {
  const { maxSets, targetScore, decidingSetTargetScore } = format;
  return [
    matchFormatOf(format)?.name ?? `${maxSets} 局`,
    `每局 ${targetScore ?? NEW_PLAYING_FORMAT.targetScore} 分`,
    ...(maxSets !== null && maxSets > 1
      ? [`決勝局 ${decidingSetTargetScore} 分`]
      : []),
  ].join(" · ");
};

const FormatFields = ({
  startedSets,
  draft: { maxSets, setMaxSets, target, deciding },
}: {
  startedSets: number;
  draft: ReturnType<typeof useFormatDraft>;
}) => {
  const chosen = matchFormatOf({ maxSets });

  return (
    <>
      <ChoiceGroup aria-label={LABEL}>
        {MATCH_FORMATS.map((format) => (
          <Choice
            key={format.name}
            isChosen={format === chosen}
            disabledReason={
              isMaxSetsBelowStarted(format.maxSets, startedSets)
                ? `已開始第 ${startedSets} 局`
                : undefined
            }
            onClick={() => setMaxSets(format.maxSets)}
          >
            {format.name}
          </Choice>
        ))}
      </ChoiceGroup>
      <Hint>{chosen?.rule ?? "請選擇賽制。"}</Hint>
      <FieldTitle>每局目標分數</FieldTitle>
      <PointsField label="每局目標分數" points={target} />
      {startedSets > 0 && <Hint>只影響之後新增的局。</Hint>}
      {chosen && chosen.maxSets !== 1 && chosen.maxSets !== null && (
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

export const FormatDraftRow = ({
  value,
  onChange,
}: {
  value: ChosenFormat;
  onChange: (value: ChosenFormat) => void;
}) => (
  <SettingRow label={LABEL} value={describe(value)} fitVisibleViewport>
    {({ close }) => (
      <DraftEditor
        value={value}
        onDone={(format) => {
          onChange(format);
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
  value: ChosenFormat;
  onDone: (value: ChosenFormat) => void;
}) => {
  const draft = useFormatDraft(value);

  return (
    <SettingEditor
      title={LABEL}
      description={DESCRIPTION}
      isValid={draft.value !== null}
      onSubmit={() => onDone(draft.value!)}
    >
      <FormatFields startedSets={0} draft={draft} />
    </SettingEditor>
  );
};

export const FormatRow = ({
  game,
  route,
  onSaved,
}: {
  game: GameView;
  route?: ResultRoute;
  onSaved: () => void;
}) => (
  <SettingRow label={LABEL} value={describe(formatOf(game))}>
    {(controls) => (
      <SavedEditor
        gameId={game.id}
        stored={formatOf(game)}
        controls={controls}
        route={route}
        onSaved={onSaved}
      />
    )}
  </SettingRow>
);

const SavedEditor = ({
  gameId,
  stored,
  controls: { isSaving, setIsSaving, close },
  route,
  onSaved,
}: {
  gameId: string;
  stored: Format;
  controls: EditorControls;
  route?: ResultRoute;
  onSaved: () => void;
}) => {
  const { game } = useGame(gameId);
  const submitRef = useRef<HTMLButtonElement>(null);
  const draft = useFormatDraft(stored);
  const change = useSettingChange<Format>({
    gameId,
    url: `/api/games/${gameId}/format`,
    stored,
    conflictReason: "FORMAT_CHANGED",
    apply: withFormat,
    route,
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
      isSaving={isSaving && !change.question}
      submitRef={submitRef}
      onSubmit={() => change.submit(draft.value!)}
    >
      <FormatFields startedSets={game?.sets.length ?? 0} draft={draft} />
      <SettingQuestion
        setting={LABEL}
        game={game}
        isSaving={isSaving}
        change={change}
        describe={describe}
        returnFocusTo={submitRef}
        onCurrentKeep={draft.reset}
      />
    </SettingEditor>
  );
};
