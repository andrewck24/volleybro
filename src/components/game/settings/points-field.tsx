"use client";
import { Choice, ChoiceGroup } from "@/components/game/settings/choice-group";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_TARGET_SCORE, MIN_TARGET_SCORE } from "@/entities/game";
import {
  TARGET_SCORE_PRESETS,
  type usePointsDraft,
} from "@/hooks/use-points-draft";
import { cn } from "@/lib/utils";
import { useId, useState } from "react";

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
        {TARGET_SCORE_PRESETS.map((preset) => (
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
