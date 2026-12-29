import { isDraftSubmittable } from "@/lib/features/game/helpers";
import type { ReduxEntryDraft } from "@/lib/features/game/types";

export type ProgressStep = {
  key: string;
  caption: string;
};

const STEPS: ProgressStep[] = [
  { key: "player", caption: "選擇球員或對方失誤" },
  { key: "home", caption: "我方得失分紀錄" },
  { key: "away", caption: "對方得失分紀錄" },
];

const PLAYERLESS_STEPS: ProgressStep[] = [
  { key: "player", caption: "選擇球員或對方失誤" },
  { key: "away", caption: "對方得失分紀錄" },
];

export type EntryProgress = {
  steps: ProgressStep[];
  activeStep: number;
  reachableSteps: number[];
  submittable: boolean;
};

export function getEntryProgress(draft: ReduxEntryDraft): EntryProgress {
  const { player, choice } = draft;
  const submittable = isDraftSubmittable(draft);
  const isWithoutOurPlayer =
    choice !== null && (choice.side === "away" || player === null);

  if (isWithoutOurPlayer) {
    return {
      steps: PLAYERLESS_STEPS,
      activeStep: 1,
      reachableSteps: [0, 1],
      submittable,
    };
  }

  const activeStep = !player ? 0 : !choice ? 1 : 2;
  const reachableSteps = [0];
  if (player) reachableSteps.push(1);
  if (player && choice) reachableSteps.push(2);

  return {
    steps: STEPS,
    activeStep,
    reachableSteps,
    submittable,
  };
}
