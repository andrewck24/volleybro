import GameOverview from "@/components/game/overview";
import { StatusBarColor } from "@/components/layout/status-bar-color";

const GameOverviewPage = async (props: {
  params: Promise<{ gameId: string }>;
}) => {
  const params = await props.params;
  const { gameId } = params;

  return (
    <>
      <StatusBarColor color="var(--color-background)" />
      <GameOverview gameId={gameId} />
    </>
  );
};

export default GameOverviewPage;
