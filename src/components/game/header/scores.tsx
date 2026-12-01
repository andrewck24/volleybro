"use client";
import { Figure } from "@/components/custom/stats/figures";
import { SetTally } from "@/components/game/header/set-tally";
import { SyncIndicator } from "@/components/game/header/sync-indicator";
import { TeamName } from "@/components/custom/team-name";
import { deriveSetsWon } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import { useAppSelector } from "@/lib/redux/hooks";
import { cn } from "@/lib/utils";
import { MdOutlineSportsVolleyball } from "react-icons/md";

export const Scores = ({
  gameId,
  onClick,
}: {
  gameId: string;
  onClick: () => void;
}) => {
  const { game } = useGame(gameId);
  const { scores, isSetPoint } = useAppSelector(
    (state) => state.game.general.status,
  );
  const isHomeSetPoint = isSetPoint && scores.home > scores.away;
  const isAwaySetPoint = isSetPoint && scores.away > scores.home;
  const { home: setsWonHome, away: setsWonAway } = game
    ? deriveSetsWon(game.sets, game.info.scoring)
    : { home: 0, away: 0 };
  const setsNeeded = game ? Math.ceil(game.info.scoring.setCount / 2) : 0;

  return (
    <div
      className="flex h-21 min-w-0 flex-1 flex-row items-center justify-center gap-1 narrow:h-17"
      onClick={onClick}
    >
      <Container className="border-primary">
        <Figure
          value={scores.home}
          size="lg"
          variant={isHomeSetPoint ? "primary" : "default"}
          className="h-14 w-16 font-bold narrow:h-10 narrow:w-11 narrow:text-3xl"
        />
        <Team>{game?.teams?.home?.name || "我方"}</Team>
      </Container>
      <SetTally won={setsWonHome} needed={setsNeeded} side="home" />
      <div className="flex h-full w-16 shrink-0 flex-col items-center justify-center gap-1">
        <MdOutlineSportsVolleyball className="size-12 narrow:size-10" />
        <SyncIndicator gameId={gameId} />
      </div>
      <SetTally won={setsWonAway} needed={setsNeeded} side="away" />
      <Container className="border-away">
        <Figure
          value={scores.away}
          size="lg"
          variant={isAwaySetPoint ? "away" : "default"}
          className="h-14 w-16 font-bold narrow:h-10 narrow:w-11 narrow:text-3xl"
        />
        <Team>{game?.teams?.away?.name || "對手"}</Team>
      </Container>
    </div>
  );
};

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
        "flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-1 border-b-4 text-[3rem] leading-none font-bold",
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
