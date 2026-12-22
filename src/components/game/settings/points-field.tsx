"use client";
import { Choice, ChoiceGroup } from "@/components/game/settings/choice-group";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MAX_TARGET_SCORE,
  MIN_TARGET_SCORE,
  type MatchScoring,
} from "@/entities/game";
import { TargetScoreFieldSchema } from "@/lib/features/game/types";
import { cn } from "@/lib/utils";
import { useId, useState } from "react";

const PRESETS = [15, 25];

type Points = NonNullable<MatchScoring["targetScore"]>;
type PointsDraft = { preset: Points | null; isCustom: boolean; custom: string };

export const usePointsDraft = (initial: Points | null) => {
  const [draft, setDraft] = useState<PointsDraft>(() => draftOf(initial));
  const custom = TargetScoreFieldSchema.safeParse(draft.custom);
  const value = draft.isCustom ? (custom.data ?? null) : draft.preset;

  return {
    draft,
    setDraft,
    value,
    error: custom.error?.issues[0]?.message,
    reset: (points: Points) => setDraft(draftOf(points)),
  };
};

const draftOf = (points: Points | null): PointsDraft => {
  const isCustom = points !== null && !PRESETS.includes(points);
  return {
    preset: isCustom ? null : points,
    isCustom,
    custom: isCustom ? `${points}` : "",
  };
};

export const PointsField = ({
  label,
  points: { draft, setDraft, error },
}: {
  label: string;
  points: ReturnType<typeof usePointsDraft>;
}) => {
  const id = useId();
  const [isFocusRequested, setIsFocusRequested] = useState(false);
  const isRejected = error !== undefined && draft.custom !== "";

  const handleCustomChoose = () => {
    setIsFocusRequested(true);
    setDraft({ ...draft, isCustom: true });
  };

  return (
    <>
      <ChoiceGroup aria-label={label}>
        {PRESETS.map((preset) => (
          <Choice
            key={preset}
            isChosen={!draft.isCustom && draft.preset === preset}
            onClick={() => setDraft({ ...draft, preset, isCustom: false })}
          >
            {preset} 分
          </Choice>
        ))}
        <Choice
          isChosen={draft.isCustom}
          onClick={handleCustomChoose}
          className="col-span-2"
        >
          自訂
        </Choice>
      </ChoiceGroup>
      {draft.isCustom && (
        <div className="flex flex-col gap-1.5 pt-2">
          <Label htmlFor={id} className="gap-0 text-subheadline">
            <span className="sr-only">{label}</span>
            自訂分數
          </Label>
          <Input
            id={id}
            autoFocus={isFocusRequested}
            autoComplete="off"
            inputMode="numeric"
            placeholder={`${MIN_TARGET_SCORE}–${MAX_TARGET_SCORE}`}
            value={draft.custom}
            aria-invalid={isRejected}
            aria-describedby={`${id}-message`}
            onChange={(event) =>
              setDraft({ ...draft, custom: event.target.value })
            }
            className="h-11 ring-foreground/50"
          />
          <p
            id={`${id}-message`}
            role="status"
            className={cn(
              "text-subheadline",
              isRejected ? "text-error-text" : "text-muted-foreground",
            )}
          >
            {error}
          </p>
        </div>
      )}
    </>
  );
};
