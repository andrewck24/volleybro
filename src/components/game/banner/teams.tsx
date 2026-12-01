"use client";
import { Figure } from "@/components/custom/stats/figures";
import { TeamName } from "@/components/custom/team-name";
import { Skeleton } from "@/components/ui/skeleton";
import { deriveSetsWon } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import type { MatchView, SetView } from "@/lib/features/game/types";
import type { ReactNode } from "react";
import { RiGroupLine } from "react-icons/ri";

export const Teams = ({ gameId }: { gameId: string }) => {
  const { game } = useGame(gameId);

  return (
    <TeamsRow
      avatar={<RiGroupLine className="size-15" />}
      home={
        <TeamName className="w-fit">
          {game!.teams.home?.name || "我方"}
        </TeamName>
      }
      score={<SetScore sets={game!.sets} scoring={game!.info.scoring} />}
      away={
        <TeamName className="w-fit">
          {game!.teams.away?.name || "對手"}
        </TeamName>
      }
    />
  );
};

export function TeamsSkeleton() {
  const label = <Skeleton className="my-1 h-4 w-20 max-w-full" />;

  return (
    <TeamsRow
      avatar={<Skeleton className="size-15 rounded-md" />}
      home={label}
      score={
        <>
          <Skeleton className="size-16 rounded-lg" />
          <Skeleton className="h-4 w-1" />
          <Skeleton className="size-16 rounded-lg" />
        </>
      }
      away={label}
    />
  );
}

function TeamsRow({
  avatar,
  home,
  score,
  away,
}: {
  avatar: ReactNode;
  home: ReactNode;
  score: ReactNode;
  away: ReactNode;
}) {
  return (
    <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 py-2">
      <TeamSlot avatar={avatar}>{home}</TeamSlot>
      <div className="flex items-center justify-center gap-2">{score}</div>
      <TeamSlot avatar={avatar}>{away}</TeamSlot>
    </div>
  );
}

function TeamSlot({
  avatar,
  children,
}: {
  avatar: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2">
      {avatar}
      {children}
    </div>
  );
}

const SetScore = ({
  sets,
  scoring,
}: {
  sets: SetView[];
  scoring: MatchView["scoring"];
}) => {
  const { home: homeSetsWon, away: awaySetsWon } = deriveSetsWon(sets, scoring);
  const isHomeWin = homeSetsWon > awaySetsWon;
  const isAwayWin = awaySetsWon > homeSetsWon;

  return (
    <>
      <Figure
        value={homeSetsWon}
        size="lg"
        variant={isHomeWin ? "primaryText" : "secondary"}
      />
      <div className="font-medium text-muted-foreground">:</div>
      <Figure
        value={awaySetsWon}
        size="lg"
        variant={isAwayWin ? "awayText" : "secondary"}
      />
    </>
  );
};
