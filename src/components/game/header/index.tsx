"use client";
import { ScoreTip } from "@/components/game/header/score-tip";
import { Scores } from "@/components/game/header/scores";
import type { SheetOpeners } from "@/components/game/options";
import { Button } from "@/components/ui/button";
import type { useScoreTip } from "@/hooks/use-score-tip";
import { useRouter } from "next/navigation";
import { afterBackConfirmation } from "@/hooks/use-back-confirmation";
import { RiArrowLeftSLine, RiSettings4Line } from "react-icons/ri";

export const GameHeader = ({
  gameId,
  tip,
  openers,
  onStatsOpen,
  onSettingsOpen,
}: {
  gameId: string;
  tip?: ReturnType<typeof useScoreTip>;
  openers?: SheetOpeners;
  onStatsOpen?: () => void;
  onSettingsOpen?: () => void;
}) => {
  const router = useRouter();

  const handleStatsOpen = () => {
    tip?.end();
    onStatsOpen?.();
  };

  return (
    <header className="relative z-10 w-full max-w-160 shrink-0 rounded-b-xl bg-card pt-[env(safe-area-inset-top)]">
      <div className="@container px-gutter">
        <div className="grid min-h-22 grid-cols-[auto_minmax(0,1fr)_auto] items-center justify-between gap-x-2 py-0.5 narrow:min-h-18">
          <Button
            variant="glass"
            size="icon"
            onClick={() =>
              afterBackConfirmation(() => router.push(`/game/${gameId}`))
            }
          >
            <RiArrowLeftSLine />
            <span className="sr-only">比賽總覽</span>
          </Button>
          {gameId && onStatsOpen ? (
            <Scores
              gameId={gameId}
              openerRef={openers?.stats}
              onStatsOpen={handleStatsOpen}
            />
          ) : (
            <div />
          )}
          {onSettingsOpen ? (
            <Button
              ref={openers?.settings}
              variant="glass"
              size="icon"
              className="col-start-3 row-start-1"
              onClick={onSettingsOpen}
            >
              <RiSettings4Line />
              <span className="sr-only">比賽設定</span>
            </Button>
          ) : (
            <div aria-hidden className="size-control shrink-0" />
          )}
        </div>
      </div>
      {tip?.isOpen && <ScoreTip onDismiss={tip.dismiss} onEnd={tip.end} />}
    </header>
  );
};
