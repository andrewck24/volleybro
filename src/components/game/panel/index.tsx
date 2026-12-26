"use client";
import { Panel } from "@/components/custom/panel";
import { getEntryProgress } from "@/components/game/panel/entry-progress";
import { GameMoves } from "@/components/game/panel/moves";
import { EntryProgressBar } from "@/components/game/panel/progress-bar";
import { Substitutes } from "@/components/game/panel/substitutes";
import { useStepSwipe } from "@/components/game/panel/use-step-swipe";
import { gameActions } from "@/lib/features/game/game-slice";
import type { GameDraftMode } from "@/lib/features/game/types";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
import { cn } from "@/lib/utils";

export const GamePanel = ({
  gameId,
  mode,
  className,
}: {
  gameId: string;
  mode: GameDraftMode;
  className?: string;
}) => {
  const dispatch = useAppDispatch();
  const { status, entryDraft: draft } = useAppSelector(
    (state) => state.game[mode],
  );
  const { steps, reachableSteps } = getEntryProgress(draft);

  const isOpponentError = steps.length === 2;
  const playerComplete = Boolean(draft.home.player?.id);
  const lastStep = steps.length - 1;
  const activeStep = isOpponentError
    ? status.panel === "away"
      ? 1
      : 0
    : !playerComplete
      ? 0
      : status.panel === "away"
        ? 2
        : 1;

  const onStepChange = (index: number) => {
    if (!reachableSteps.includes(index)) return;
    dispatch(
      gameActions.setPanel({
        mode,
        panel: index === lastStep ? "away" : "home",
      }),
    );
  };

  const swipe = useStepSwipe({ activeStep, reachableSteps, onStepChange });

  return (
    <Panel
      className={cn(
        "min-h-0 touch-manipulation scroll-py-1 gap-0 overflow-hidden rounded-xl pb-2",
        status.panel === "substitutes" && "min-h-45",
      )}
    >
      {status.panel !== "substitutes" && (
        <EntryProgressBar
          steps={steps}
          activeStep={activeStep}
          reachableSteps={reachableSteps}
          onStepChange={onStepChange}
        />
      )}
      {status.panel === "substitutes" ? (
        <Substitutes gameId={gameId} mode={mode} className={className} />
      ) : (
        <GameMoves mode={mode} className={className} swipe={swipe} />
      )}
    </Panel>
  );
};
