"use client";
import type { ProgressStep } from "@/components/game/panel/entry-progress";
import { useStepSwipe } from "@/components/game/panel/use-step-swipe";
import { cn } from "@/lib/utils";

const LOCKED_TITLE = "上一步尚未完成，暫時無法切換";

const CaptionText = ({ caption, name }: { caption: string; name?: string }) => {
  if (!name) return caption;
  const start = caption.indexOf(name);
  return (
    <>
      <span>{caption.slice(0, start)}</span>
      <span className="min-w-0 truncate">{name}</span>
      <span>{caption.slice(start + name.length)}</span>
    </>
  );
};

export const EntryProgressBar = ({
  steps,
  activeStep,
  reachableSteps,
  onStepChange,
}: {
  steps: ProgressStep[];
  activeStep: number;
  reachableSteps: number[];
  onStepChange: (index: number) => void;
}) => {
  const { caption: activeCaption = "", name } = steps[activeStep] ?? {};
  const swipe = useStepSwipe({ activeStep, reachableSteps, onStepChange });

  return (
    <div
      data-slot="EntryProgressBar"
      className="flex w-full flex-col gap-1 px-gutter pt-2"
    >
      <div
        data-slot="EntryProgressBarTrack"
        data-testid="entry-progress-bar-track"
        className="flex w-full gap-1"
        {...swipe}
      >
        {steps.map((step, index) => {
          const isActive = index === activeStep;
          const isReachable = reachableSteps.includes(index);

          return (
            <button
              key={step.key}
              type="button"
              aria-label={step.caption}
              aria-current={isActive ? "step" : undefined}
              aria-disabled={!isReachable}
              title={isReachable ? undefined : LOCKED_TITLE}
              onClick={() => {
                if (!isReachable) return;
                onStepChange(index);
              }}
              className={cn(
                "h-1.5 rounded-full transition-all duration-300 ease-out",
                index <= activeStep ? "bg-primary" : "bg-muted",
                isActive ? "flex-[2.5]" : "flex-1",
                !isReachable && "cursor-not-allowed opacity-50",
              )}
            />
          );
        })}
      </div>

      <p
        key={activeCaption}
        className="flex justify-center text-center text-sm whitespace-pre text-muted-foreground duration-200 animate-in fade-in slide-in-from-bottom-1"
      >
        <CaptionText caption={activeCaption} name={name} />
      </p>
    </div>
  );
};
