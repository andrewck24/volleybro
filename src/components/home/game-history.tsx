"use client";
import { ServerErrorState } from "@/components/custom/error/server-error-state";
import { GuidesForNewUser } from "@/components/custom/guides/new-user";
import { TeamName } from "@/components/custom/team-name";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemContent,
  ItemFooter,
  ItemGroup,
  ItemHeader,
} from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { useGameSummaries } from "@/hooks/use-data";
import type { GameSummaryView } from "@/lib/features/game/types";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import Link from "next/link";
import { Ref, useEffect, useRef } from "react";
import {
  RiArrowRightWideLine,
  RiGroupLine,
  RiTimerFlashLine,
} from "react-icons/ri";

interface GameHistoryProps {
  teamId: string | undefined;
  isLoading: boolean;
  refreshError: unknown;
}

export function GameHistory({
  teamId,
  isLoading: teamIdLoading,
  refreshError,
}: GameHistoryProps) {
  const {
    gameSummaries,
    mutate,
    isLoading: summariesLoading,
    error,
    isReachingEnd,
    isLoadingMore,
    setSize,
  } = useGameSummaries(teamId);

  const isLoading = teamIdLoading || summariesLoading;
  const hasData = !!gameSummaries.length;

  const lastItemRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isLoading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isReachingEnd && !isLoadingMore) {
          setSize((prev) => prev + 1);
        }
      },
      { threshold: 1 },
    );

    const currentElement = lastItemRef.current;
    if (currentElement) {
      observer.observe(currentElement);
    }

    return () => {
      observer.disconnect();
    };
  }, [isLoading, isReachingEnd, isLoadingMore, setSize, gameSummaries.length]);

  if (isLoading && !hasData) return <GameHistorySkeleton />;
  if (!hasData && (error || refreshError))
    return (
      <ServerErrorState
        error={error ?? refreshError}
        onRetry={() => mutate()}
      />
    );
  if (!teamId && !isLoading) return <GuidesForNewUser />;
  if (!hasData) return <NoMatches />;
  return (
    <ItemGroup>
      {gameSummaries.map((match, index) => (
        <Match
          key={match.id}
          match={match}
          ref={index === gameSummaries.length - 1 ? lastItemRef : null}
        />
      ))}
      {isLoadingMore && <MatchSkeleton />}
    </ItemGroup>
  );
}

interface MatchProps extends React.HTMLAttributes<HTMLDivElement> {
  match: GameSummaryView;
  ref?: Ref<HTMLDivElement>;
}

function Match({ match, ref, ...props }: MatchProps) {
  return (
    <Item
      ref={ref}
      data-slot="match"
      className="flex flex-col gap-2 bg-card px-4 py-2"
      asChild
      {...props}
    >
      <Link href={`/game/${match.id}`}>
        <ItemHeader className="flex w-full flex-row items-center justify-center gap-2">
          <span className="flex-1">{match.info.name || "Regular Game"}</span>
          <MatchResultBadge result={match.result} />
          <span>
            {match.info.time?.date
              ? format(new Date(match.info.time.date), "MMM. dd")
              : "no date"}
          </span>
        </ItemHeader>
        <ItemContent className="w-full text-xl">
          <TeamInfo team={match.teams.home} isHome isEarly={match.isEarly} />
          <TeamInfo
            team={match.teams.away}
            isHome={false}
            isEarly={match.isEarly}
          />
        </ItemContent>
        <ItemFooter className="flex w-full flex-row items-center justify-end text-muted-foreground">
          {match.isEarly && (
            <span className="mr-auto flex items-center gap-1">
              <RiTimerFlashLine aria-hidden className="shrink-0" />
              提前結束的比賽
            </span>
          )}
          查看比賽
          <RiArrowRightWideLine />
        </ItemFooter>
      </Link>
    </Item>
  );
}

const RESULT_BADGES = {
  home: { variant: "default", label: "獲勝" },
  away: { variant: "away", label: "落敗" },
  draw: { variant: "secondary", label: "和局" },
} as const;

function MatchResultBadge({ result }: { result: GameSummaryView["result"] }) {
  if (result === null) return <Badge variant="secondary">進行中</Badge>;
  const { variant, label } = RESULT_BADGES[result.winner];
  return <Badge variant={variant}>{label}</Badge>;
}

function TeamInfo({
  team,
  isHome,
  isEarly,
}: {
  team: GameSummaryView["teams"]["home"];
  isHome: boolean;
  isEarly: boolean;
}) {
  return (
    <div className="flex flex-row items-center justify-start">
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <RiGroupLine className="shrink-0" />
        <TeamName>{team.name || (isHome ? "我方" : "對手")}</TeamName>
      </span>
      <div className="flex flex-none flex-row items-center gap-2">
        {isEarly && (
          <RiTimerFlashLine
            aria-hidden
            className={cn(
              "size-5 text-muted-foreground",
              !isHome && "invisible",
            )}
          />
        )}
        <span className="text-3xl font-medium">{team.sets}</span>
        <div className="flex max-w-36 flex-wrap justify-end gap-x-1.5">
          {team.scores.map(
            (score, index) =>
              score && (
                <span
                  key={index}
                  className="flex w-6 items-center justify-center text-lg"
                >
                  {score}
                </span>
              ),
          )}
        </div>
      </div>
    </div>
  );
}

function GameHistorySkeleton() {
  return (
    <ItemGroup>
      {Array.from({ length: 6 }, (_, i) => (
        <MatchSkeleton key={i} />
      ))}
    </ItemGroup>
  );
}

function MatchSkeleton() {
  return (
    <Item className="w-full gap-2 bg-card px-4 py-2">
      <ItemHeader className="flex w-full flex-row">
        <Skeleton className="mr-auto h-5 w-28 rounded-md" />
        <Skeleton className="h-5 w-28 rounded-md" />
      </ItemHeader>
      <ItemContent className="w-full text-xl">
        <div className="flex flex-row gap-2">
          <Skeleton className="my-1 size-6" />
          <Skeleton className="my-1 mr-auto h-6 w-32" />
          <Skeleton className="my-1 h-7 w-32" />
        </div>
        <div className="flex flex-row gap-2">
          <Skeleton className="my-1 size-6" />
          <Skeleton className="my-1 mr-auto h-6 w-32" />
          <Skeleton className="my-1 h-7 w-32" />
        </div>
      </ItemContent>
      <ItemFooter className="flex w-full flex-row items-center justify-end">
        <Skeleton className="h-5 w-24 rounded-md" />
      </ItemFooter>
    </Item>
  );
}

function NoMatches() {
  return (
    <Empty className="border border-dashed">
      <EmptyMedia variant="icon">
        <RiGroupLine />
      </EmptyMedia>
      <EmptyHeader>
        <EmptyTitle>沒有比賽</EmptyTitle>
        <EmptyDescription>開始記錄你的第一場比賽吧！</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
