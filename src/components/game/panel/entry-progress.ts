import { isPointAction } from "@/entities/game";
import { isDraftSubmittable } from "@/lib/features/game/helpers";
import type {
  GamePlayerView,
  ReduxEntryDraft,
  ReduxStatus,
} from "@/lib/features/game/types";

export type ProgressStep = {
  key: string;
  caption: string;
  name?: string;
};

const FIRST_STEP: ProgressStep = {
  key: "player",
  caption: "點選上方球員，或下方失分方",
};

const OURS_CAPTION = "我方得失分紀錄";
const OPPONENT_CAPTION = "對方得失分紀錄";

const LOSER_CAPTIONS = { home: "我方失分原因", away: "對方失分原因" };

export type EntryProgress = {
  steps: ProgressStep[];
  activeStep: number;
  reachableSteps: number[];
  submittable: boolean;
};

const playerStep = (player?: GamePlayerView): ProgressStep => {
  if (!player) return { key: "home", caption: OURS_CAPTION };
  const { number, name } = player;
  return {
    key: "home",
    caption: `${number} 號 ${name ? `${name} ` : ""}得失分紀錄`,
    name,
  };
};

const opponentStep = ({ choice }: ReduxEntryDraft): ProgressStep => ({
  key: "away",
  caption: !choice
    ? OPPONENT_CAPTION
    : isPointAction(choice)
      ? "對方失誤（可略過）"
      : "對方得分",
});

export function getEntryProgress(
  draft: ReduxEntryDraft,
  { panel, player }: { panel: ReduxStatus["panel"]; player?: GamePlayerView },
): EntryProgress {
  const submittable = isDraftSubmittable(draft);
  const isLastPanel = panel === "away";

  if (!draft.player && draft.loser) {
    return {
      steps: [
        FIRST_STEP,
        { key: "cause", caption: LOSER_CAPTIONS[draft.loser] },
      ],
      activeStep: isLastPanel ? 1 : 0,
      reachableSteps: [0, 1],
      submittable,
    };
  }

  const reachableSteps = [0];
  if (draft.player) reachableSteps.push(1);
  if (draft.player && draft.choice) reachableSteps.push(2);

  return {
    steps: [FIRST_STEP, playerStep(player), opponentStep(draft)],
    activeStep: !draft.player ? 0 : isLastPanel ? 2 : 1,
    reachableSteps,
    submittable,
  };
}
