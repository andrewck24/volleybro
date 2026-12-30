import type { PlayingFormat } from "@/entities/game";
import { TargetScoreFieldSchema } from "@/lib/features/game/types";
import { useState } from "react";

export const TARGET_SCORE_PRESETS = [15, 25];

type Points = NonNullable<PlayingFormat["targetScore"]>;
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
  const isCustom = points !== null && !TARGET_SCORE_PRESETS.includes(points);
  return {
    preset: isCustom ? null : points,
    isCustom,
    custom: isCustom ? `${points}` : "",
  };
};
