"use client";
import { ReadErrorPage } from "@/components/custom/error/read-error-page";
import { Banner } from "@/components/game/banner";
import { TeamsSkeleton } from "@/components/game/banner/teams";
import { Header } from "@/components/game/overview-header";
import { Stats } from "@/components/game/stats";
import { Card, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useDropAbandonedGuardEntry } from "@/hooks/use-match-navigation";
import { useGame } from "@/hooks/use-data";
import { errorInsteadOf } from "@/lib/api/read-error";

const GameOverview = ({ gameId }: { gameId: string }) => {
  const { game, error, isLoading, mutate } = useGame(gameId);
  useDropAbandonedGuardEntry(!isLoading && Boolean(game));
  const readError = errorInsteadOf(game, error);
  if (readError)
    return <ReadErrorPage errors={[readError]} onRetry={() => mutate()} />;
  if (isLoading || !game) return <GameOverviewSkeleton />;

  return (
    <>
      <Header game={game} />
      <Banner game={game} />
      {game.sets.length > 0 && <Stats gameId={gameId} />}
    </>
  );
};

function GameOverviewSkeleton() {
  return (
    <>
      <div className="fixed top-0 left-0 z-10 flex h-[calc(env(safe-area-inset-top)+var(--header-height))] w-full items-center gap-4 bg-background px-[5%] pt-[env(safe-area-inset-top)]">
        <Skeleton className="size-control rounded-full" />{" "}
        <Skeleton className="my-0.5 h-5 w-24" />
        <Skeleton className="ml-auto size-control rounded-full" />
      </div>

      <Card className="w-full gap-2 px-4 py-3">
        <div className="flex w-full flex-col items-center gap-1 pt-2">
          <Skeleton className="my-0.5 h-4 w-40" />
          <Skeleton className="my-0.5 h-4 w-28" />
        </div>
        <TeamsSkeleton />
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-16 w-full" />
        ))}
        <Skeleton className="h-control-lg w-full" />
      </Card>

      <Card className="w-full">
        <CardHeader>
          <Skeleton className="my-0.5 h-5 w-20" />
        </CardHeader>
        <div className="space-y-2 p-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex justify-between">
              <Skeleton className="my-0.5 h-4 w-24" />
              <Skeleton className="my-0.5 h-4 w-16" />
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

export default GameOverview;
