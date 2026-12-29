import { NEW_PLAYING_FORMAT } from "@/entities/game";
import { usePointsDraft } from "@/hooks/use-points-draft";
import type { Scoring } from "@/lib/features/game/helpers";
import type { TMatchInfoForm } from "@/lib/features/game/types";
import { useState } from "react";

export type ChosenScoring = TMatchInfoForm["scoring"];
type SetCount = ChosenScoring["setCount"];

export const MATCH_FORMATS: {
  setCount: SetCount;
  name: string;
  rule: string;
}[] = [
  { setCount: 3, name: "BO3", rule: "三戰兩勝，第 3 局是決勝局。" },
  { setCount: 5, name: "BO5", rule: "五戰三勝，第 5 局是決勝局。" },
  { setCount: 1, name: "單局", rule: "只打一局，沒有決勝局。" },
  {
    setCount: null,
    name: "不限局數",
    rule: "不設局數，也沒有決勝局。沒有局在進行時，依雙方贏的局數顯示勝、敗或和局。",
  },
];

export const formatOf = ({
  setCount,
}: {
  setCount: number | null | undefined;
}) => MATCH_FORMATS.find((format) => format.setCount === setCount);

export const useScoringDraft = (initial: Scoring) => {
  const [setCount, setSetCount] = useState(formatOf(initial)?.setCount);
  const target = usePointsDraft(
    initial.targetScore ?? NEW_PLAYING_FORMAT.targetScore,
  );
  const deciding = usePointsDraft(initial.decidingSetPoints);
  const decidingSetPoints =
    setCount === 1 || setCount === null
      ? (deciding.value ?? NEW_PLAYING_FORMAT.decidingSetPoints)
      : deciding.value;
  const value: ChosenScoring | null =
    setCount !== undefined &&
    target.value !== null &&
    decidingSetPoints !== null
      ? { setCount, targetScore: target.value, decidingSetPoints }
      : null;

  const reset = (scoring: Scoring) => {
    setSetCount(formatOf(scoring)?.setCount);
    target.reset(scoring.targetScore ?? NEW_PLAYING_FORMAT.targetScore);
    deciding.reset(scoring.decidingSetPoints);
  };

  return { setCount, setSetCount, target, deciding, value, reset };
};
