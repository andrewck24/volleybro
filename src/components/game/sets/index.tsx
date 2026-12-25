"use client";
import { ReadErrorPage } from "@/components/custom/error/read-error-page";
import { Teams, TeamsSkeleton } from "@/components/game/banner/teams";
import { Header } from "@/components/game/overview-header";
import { SetsList } from "@/components/game/sets/list";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useGame } from "@/hooks/use-data";
import { errorInsteadOf, isMissing } from "@/lib/api/read-error";

const SetsOverview = ({ gameId }: { gameId: string }) => {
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
  if (isLoading || !game) return <MatchSetsSkeleton />;

  return (
    <Card className="w-full">
      <Header title="各局紀錄" url={`/game/${gameId}`} />
      <Teams gameId={gameId} />
      <SetsList gameId={gameId} />
    </Card>
  );
};

function MatchSetsSkeleton() {
  return (
    <Card className="w-full">
      <div className="flex items-center justify-between p-4">
        <Skeleton className="my-0.5 h-4 w-24" />
        <Skeleton className="size-5" />
      </div>

      <TeamsSkeleton />

      <div className="flex flex-col gap-2 px-4 pb-4">
        {Array.from({ length: 3 }, (_, i) => (
          <div
            key={i}
            className="flex items-center justify-between rounded-md border p-4"
          >
            <Skeleton className="my-0.5 h-6 w-8" />
            <Skeleton className="my-0.5 h-5 w-16" />
            <Skeleton className="my-0.5 h-6 w-8" />
          </div>
        ))}
      </div>
    </Card>
  );
}

export default SetsOverview;
