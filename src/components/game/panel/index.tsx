"use client";
import { Panel } from "@/components/custom/panel";
import { getEntryProgress } from "@/components/game/panel/entry-progress";
import { GameMoves } from "@/components/game/panel/moves";
import { EntryProgressBar } from "@/components/game/panel/progress-bar";
import { Substitutes } from "@/components/game/panel/substitutes";
import { useStepSwipe } from "@/components/game/panel/use-step-swipe";
import { useGame } from "@/hooks/use-data";
import { gameActions } from "@/lib/features/game/game-slice";
import type { GameDraftMode } from "@/lib/features/game/types";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
import { cn } from "@/lib/utils";

export const GamePanel = ({
  gameId,
  mode,
  className,
  isPreselecting,
}: {
  gameId: string;
  mode: GameDraftMode;
  className?: string;
  isPreselecting?: boolean;
}) => {
  const dispatch = useAppDispatch();
  const { status, entryDraft: draft } = useAppSelector(
    (state) => state.game[mode],
  );
  const { game } = useGame(gameId);
  const player = game?.teams.home.players.find(
    ({ id }) => id === draft.player?.id,
  );
  const { steps, activeStep, reachableSteps } = getEntryProgress(draft, {
    panel: status.panel,
    player,
  });
  const lastStep = steps.length - 1;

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
        <GameMoves
          mode={mode}
          className={className}
          swipe={swipe}
          isPreselecting={isPreselecting}
        />
      )}
    </Panel>
  );
};
