"use client";
import { ReadErrorPage } from "@/components/custom/error/read-error-page";
import { Banner } from "@/components/game/banner";
import { TeamsSkeleton } from "@/components/game/banner/teams";
import { Header } from "@/components/game/overview-header";
import { Stats } from "@/components/game/stats";
import { Card, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useGame } from "@/hooks/use-data";
import { errorInsteadOf, isMissing } from "@/lib/api/read-error";

const GameOverview = ({ gameId }: { gameId: string }) => {
  const { game, error, isLoading, mutate } = useGame(gameId);
  const readError = errorInsteadOf(game, error);
  if (readError)
    return (
      <ReadErrorPage
        errors={[readError]}
        onRetry={() => mutate()}
        isParentMissing={isMissing(readError)}
      />
    );
  if (isLoading || !game) return <GameOverviewSkeleton />;

  return (
    <>
      <Header title="賽事總覽" url="/home" />
      <Banner gameId={gameId} />
      <Stats gameId={gameId} />
    </>
  );
};

function GameOverviewSkeleton() {
  return (
    <>
      <div className="fixed top-0 left-0 z-10 flex h-[calc(env(safe-area-inset-top)+var(--header-height))] w-full items-center gap-4 bg-background px-[5%] pt-[env(safe-area-inset-top)]">
        <Skeleton className="size-control rounded-full" />{" "}
        <Skeleton className="my-0.5 h-5 w-24 flex-1" />
      </div>

      <div className="flex w-full flex-col items-center justify-center bg-card px-4 py-2">
        <div className="flex w-full flex-col items-center gap-1 pt-2">
          <Skeleton className="my-0.5 h-4 w-40" />
          <Skeleton className="my-0.5 h-4 w-28" />
        </div>

        <TeamsSkeleton />

        <div className="flex w-full flex-row items-center justify-center gap-2">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="my-0.5 h-5 w-12" />
          ))}
        </div>

        <div className="grid w-full grid-cols-2 gap-2 py-2">
          <Skeleton className="h-control-lg w-full" />
          <Skeleton className="h-control-lg w-full" />
        </div>
      </div>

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
