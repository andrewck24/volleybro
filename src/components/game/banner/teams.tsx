"use client";
import { TeamName } from "@/components/custom/team-name";
import { Skeleton } from "@/components/ui/skeleton";
import { deriveSetsWon } from "@/entities/game";
import type { GameView } from "@/lib/features/game/types";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export const Teams = ({ game }: { game: GameView }) => {
  const { home, away } = deriveSetsWon(game.sets);

  return (
    <TeamsRow
      home={
        <TeamName className="text-center">
          {game.teams.home.name || "我方"}
        </TeamName>
      }
      score={
        <>
          <b className={cn(home > away && "text-primary-text")}>{home}</b>
          <span className="text-base text-muted-foreground">：</span>
          <b className={cn(away > home && "text-away-text")}>{away}</b>
        </>
      }
      away={
        <TeamName className="text-center">
          {game.teams.away.name || "對手"}
        </TeamName>
      }
    />
  );
};

export function TeamsSkeleton() {
  const label = <Skeleton className="mx-auto h-4 w-20 max-w-full" />;

  return (
    <TeamsRow
      home={label}
      score={<Skeleton className="h-11 w-20" />}
      away={label}
    />
  );
}

function TeamsRow({
  home,
  score,
  away,
}: {
  home: ReactNode;
  score: ReactNode;
  away: ReactNode;
}) {
  return (
    <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 py-2 text-base font-medium">
      {home}
      <div className="flex items-center justify-center gap-1 text-[2.75rem]/none tabular-nums">
        {score}
      </div>
      {away}
    </div>
  );
}
