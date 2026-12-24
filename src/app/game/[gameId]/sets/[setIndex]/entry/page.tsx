import Game from "@/components/game";

const PLAIN_DIGITS_RE = /^\d+$/;

const GameEntryPage = async (props: {
  params: Promise<{ gameId: string; setIndex: string }>;
}) => {
  const { gameId, setIndex } = await props.params;

  return (
    <Game
      gameId={gameId}
      setIndex={PLAIN_DIGITS_RE.test(setIndex) ? Number(setIndex) : NaN}
    />
  );
};

export default GameEntryPage;
