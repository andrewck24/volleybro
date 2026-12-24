"use client";
import { Figure } from "@/components/custom/stats/figures";
import { SetTally } from "@/components/game/header/set-tally";
import { SyncIndicator } from "@/components/game/header/sync-indicator";
import { TeamName } from "@/components/custom/team-name";
import { deriveSetsWon, setCountOf, setsToWin } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import { getTeamNames } from "@/lib/features/game/helpers";
import { useAppSelector } from "@/lib/redux/hooks";
import { cn } from "@/lib/utils";
import type { Ref } from "react";
import { RiBarChartFill } from "react-icons/ri";

export const Scores = ({
  gameId,
  openerRef,
  onStatsOpen,
}: {
  gameId: string;
  openerRef?: Ref<HTMLButtonElement>;
  onStatsOpen: () => void;
}) => {
  const { game } = useGame(gameId);
  const { scores, isSetPoint } = useAppSelector(
    (state) => state.game.general.status,
  );
  const isHomeSetPoint = isSetPoint && scores.home > scores.away;
  const isAwaySetPoint = isSetPoint && scores.away > scores.home;
  const { home: setsWonHome, away: setsWonAway } = game
    ? deriveSetsWon(game.sets)
    : { home: 0, away: 0 };
  const setCount = game ? setCountOf(game.info.scoring.setCount) : null;
  const setsNeeded = setCount === null ? null : setsToWin(setCount);

  const { home: homeName, away: awayName } = getTeamNames(game);

  return (
    <div className="grid min-w-0 @max-2xs:col-span-3 @max-2xs:row-start-2">
      <button
        ref={openerRef}
        type="button"
        aria-label={`查看數據總覽，${homeName} ${scores.home} 比 ${awayName} ${scores.away}，局數 ${setsWonHome} 比 ${setsWonAway}`}
        onClick={onStatsOpen}
        className="col-start-1 row-start-1 flex min-h-21 min-w-0 flex-row items-stretch justify-center gap-1 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset narrow:min-h-17"
      >
        <Container className="border-primary">
          <Figure
            value={scores.home}
            size="lg"
            variant={isHomeSetPoint ? "primary" : "default"}
            className={SCORE_CLASS_NAME}
          />
          <Team>{homeName}</Team>
        </Container>
        <SetTally won={setsWonHome} needed={setsNeeded} side="home" />
        <Centre>
          <RiBarChartFill aria-hidden className={CENTRE_ICON_CLASS_NAME} />
          <span className="size-6" />
        </Centre>
        <SetTally won={setsWonAway} needed={setsNeeded} side="away" />
        <Container className="border-away">
          <Figure
            value={scores.away}
            size="lg"
            variant={isAwaySetPoint ? "away" : "default"}
            className={SCORE_CLASS_NAME}
          />
          <Team>{awayName}</Team>
        </Container>
      </button>
      <div className="pointer-events-none col-start-1 row-start-1 flex justify-center [&_button]:pointer-events-auto">
        <Centre>
          <span className={CENTRE_ICON_CLASS_NAME} />
          <SyncIndicator gameId={gameId} />
        </Centre>
      </div>
    </div>
  );
};

const SCORE_CLASS_NAME =
  "h-14 w-16 font-bold narrow:h-10 narrow:w-11 narrow:text-3xl @max-2xs:h-10 @max-2xs:w-11 @max-2xs:text-3xl";
const CENTRE_ICON_CLASS_NAME = "size-10 narrow:size-8 @max-2xs:size-8";

const Centre = ({ children }: { children: React.ReactNode }) => (
  <div className="flex w-16 shrink-0 flex-col items-center justify-center gap-1 @max-2xs:w-10">
    {children}
  </div>
);

const Container = ({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) => {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 border-b-4 text-[3rem] leading-none font-bold",
        className,
      )}
    >
      {children}
    </div>
  );
};

const Team = ({ children }: { children: string }) => {
  return (
    <TeamName className="w-fit text-base leading-tight font-medium narrow:text-sm">
      {children}
    </TeamName>
  );
};
