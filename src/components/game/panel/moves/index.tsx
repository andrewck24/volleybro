"use client";
import { OppoMoves } from "@/components/game/panel/moves/oppo";
import { OursMoves } from "@/components/game/panel/moves/ours";
import type { useStepSwipe } from "@/components/game/panel/use-step-swipe";
import { Button } from "@/components/ui/button";
import type { GameDraftMode } from "@/lib/features/game/types";
import { useAppSelector } from "@/lib/redux/hooks";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { FiMinus, FiPlus } from "react-icons/fi";

export const GameMoves = ({
  mode,
  className,
  swipe,
  isPreselecting,
}: {
  mode: GameDraftMode;
  isPreselecting?: boolean;
  className?: string;
  swipe?: ReturnType<typeof useStepSwipe>;
}) => {
  const { status, entryDraft: draft } = useAppSelector(
    (state) => state.game[mode],
  );

  const step = status.panel === "away" ? 2 : draft.player ? 1 : 0;
  const [prevStep, setPrevStep] = useState(step);
  const [direction, setDirection] = useState<"forward" | "backward">("forward");
  if (prevStep !== step) {
    setDirection(step > prevStep ? "forward" : "backward");
    setPrevStep(step);
  }

  return (
    <div
      className={cn(
        "flex min-h-0 w-full flex-1 flex-col gap-2 overflow-hidden bg-card px-gutter py-2",
        className,
      )}
      {...swipe}
    >
      <div
        key={step}
        data-moves-step={step}
        className={cn(
          "-m-1 flex min-h-0 flex-1 scroll-py-1 flex-col overflow-y-auto p-1 duration-300 ease-out animate-in fade-in",
          direction === "forward"
            ? "slide-in-from-right-full"
            : "slide-in-from-left-full",
        )}
      >
        {status.panel === "home" ? (
          <OursMoves mode={mode} isPreselecting={isPreselecting} />
        ) : (
          <OppoMoves mode={mode} />
        )}
      </div>
    </div>
  );
};

export const Container = ({
  children,
  className,
  "data-move-grid": moveGrid,
}: {
  children?: React.ReactNode;
  className?: string;
  "data-move-grid"?: "home" | "away";
}) => {
  return (
    <div
      data-move-grid={moveGrid}
      className={cn(
        "grid w-full flex-1 auto-rows-[minmax(44px,1fr)] grid-cols-2 gap-2",
        className,
      )}
    >
      {children}
    </div>
  );
};

const WIN_STYLE =
  "bg-primary/30 text-foreground [&_svg]:text-primary-text hover:bg-primary/80";
const LOSE_STYLE =
  "bg-away/30 text-foreground [&_svg]:text-away-text hover:bg-away/80";

const moveLook = (
  win: boolean,
  toggled: boolean,
): { variant: "default" | "court" | "ghost"; tint?: string } => {
  if (toggled) return { variant: win ? "default" : "court" };
  return win
    ? { variant: "default", tint: WIN_STYLE }
    : { variant: "ghost", tint: LOSE_STYLE };
};

export const MOVE_CELL_CLASS =
  "h-full pr-1 text-[clamp(0.75rem,6.667vw,1.5rem)] leading-7";

const SIGNS = { plus: FiPlus, minus: FiMinus };

export const MoveButton = ({
  isOurPoint,
  isScoringAction,
  toggled,
  onClick,
  className,
  children,
  ...props
}: {
  isOurPoint: boolean;
  isScoringAction: boolean;
  toggled: boolean;
  onClick: () => void;
  className?: string;
  children?: React.ReactNode;
} & Pick<React.ComponentProps<"button">, "aria-label">) => {
  const look = moveLook(isOurPoint, toggled);
  const sign = isScoringAction ? "plus" : "minus";
  const Sign = SIGNS[sign];

  return (
    <Button
      data-move-outcome={isOurPoint ? "win" : "loss"}
      data-move-sign={sign}
      aria-pressed={toggled}
      variant={look.variant}
      size="lg"
      className={cn(
        MOVE_CELL_CLASS,
        "transition-colors duration-200",
        look.tint,
        className,
      )}
      onClick={onClick}
      {...props}
    >
      {children}
      <Sign />
    </Button>
  );
};
