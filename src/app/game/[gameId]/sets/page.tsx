import SetsOverview from "@/components/game/sets";
import { StatusBarColor } from "@/components/layout/status-bar-color";

const GameSetsPage = async (props: { params: Promise<{ gameId: string }> }) => {
  const { gameId } = await props.params;

  return (
    <>
      <StatusBarColor color="var(--color-background)" />
      <SetsOverview gameId={gameId} />
    </>
  );
};

export default GameSetsPage;
