import { NEW_PLAYING_FORMAT } from "@/entities/game";
import { usePointsDraft } from "@/hooks/use-points-draft";
import type { Format } from "@/lib/features/game/helpers";
import type { TMatchInfoForm } from "@/lib/features/game/types";
import { useState } from "react";

export type ChosenFormat = TMatchInfoForm["format"];
type MaxSets = ChosenFormat["maxSets"];

export const MATCH_FORMATS: {
  maxSets: MaxSets;
  name: string;
  rule: string;
}[] = [
  { maxSets: 3, name: "BO3", rule: "三戰兩勝，第 3 局是決勝局。" },
  { maxSets: 5, name: "BO5", rule: "五戰三勝，第 5 局是決勝局。" },
  { maxSets: 1, name: "單局", rule: "只打一局，沒有決勝局。" },
  {
    maxSets: null,
    name: "不限局數",
    rule: "不設局數，也沒有決勝局。沒有局在進行時，依雙方贏的局數顯示勝、敗或和局。",
  },
];

export const matchFormatOf = ({
  maxSets,
}: {
  maxSets: number | null | undefined;
}) => MATCH_FORMATS.find((format) => format.maxSets === maxSets);

export const useFormatDraft = (initial: Format) => {
  const [maxSets, setMaxSets] = useState(matchFormatOf(initial)?.maxSets);
  const target = usePointsDraft(
    initial.targetScore ?? NEW_PLAYING_FORMAT.targetScore,
  );
  const deciding = usePointsDraft(initial.decidingSetTargetScore);
  const decidingSetTargetScore =
    maxSets === 1 || maxSets === null
      ? (deciding.value ?? NEW_PLAYING_FORMAT.decidingSetTargetScore)
      : deciding.value;
  const value: ChosenFormat | null =
    maxSets !== undefined &&
    target.value !== null &&
    decidingSetTargetScore !== null
      ? { maxSets, targetScore: target.value, decidingSetTargetScore }
      : null;

  const reset = (format: Format) => {
    setMaxSets(matchFormatOf(format)?.maxSets);
    target.reset(format.targetScore ?? NEW_PLAYING_FORMAT.targetScore);
    deciding.reset(format.decidingSetTargetScore);
  };

  return { maxSets, setMaxSets, target, deciding, value, reset };
};
