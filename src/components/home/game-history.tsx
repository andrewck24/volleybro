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
import { Ref, useCallback, useEffect, useRef, useState } from "react";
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
      {...props}
      render={<Link href={`/game/${match.id}`} />}
    >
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
        <Teams match={match} />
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

const SIDES = ["home", "away"] as const;
const ROW = "flex h-9 items-center";

function Teams({ match }: { match: GameSummaryView }) {
  const { teams, isEarly } = match;
  return (
    <div className="grid grid-flow-col grid-cols-[minmax(7rem,1fr)_auto_auto_minmax(0,auto)] grid-rows-2 gap-x-2">
      {SIDES.map((side) => (
        <span key={side} className={cn(ROW, "min-w-0 gap-2")}>
          <RiGroupLine className="shrink-0" />
          <TeamName>
            {teams[side].name || (side === "home" ? "我方" : "對手")}
          </TeamName>
        </span>
      ))}
      {SIDES.map((side) => (
        <span key={side} className={ROW}>
          {isEarly && (
            <RiTimerFlashLine
              aria-hidden
              className={cn(
                "size-5 text-muted-foreground",
                side === "away" && "invisible",
              )}
            />
          )}
        </span>
      ))}
      {SIDES.map((side) => (
        <span
          key={side}
          className={cn(ROW, "justify-end text-3xl font-medium")}
        >
          {teams[side].sets}
        </span>
      ))}
      <SetScores teams={teams} />
    </div>
  );
}

function SetScores({ teams }: { teams: GameSummaryView["teams"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hasMore, setHasMore] = useState(false);

  const measure = useCallback(() => {
    const el = ref.current;
    if (el) setHasMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure, teams]);

  const scoredSets = Array.from(
    { length: Math.max(...SIDES.map((side) => teams[side].scores.length)) },
    (_, index) => index,
  ).filter((index) => SIDES.some((side) => teams[side].scores[index] !== null));

  return (
    <div
      ref={ref}
      data-testid="set-scores"
      onScroll={measure}
      className={cn(
        "row-span-2 max-w-36 [scrollbar-width:none] overflow-x-auto overscroll-x-contain [&::-webkit-scrollbar]:hidden",
        hasMore &&
          "[mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)]",
      )}
    >
      {SIDES.map((side) => (
        <div key={side} className={cn(ROW, "w-max gap-1.5")}>
          {scoredSets.map((index) => (
            <span
              key={index}
              data-testid="set-score"
              className="flex w-6 shrink-0 items-center justify-center text-lg tabular-nums"
            >
              {teams[side].scores[index]}
            </span>
          ))}
        </div>
      ))}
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
