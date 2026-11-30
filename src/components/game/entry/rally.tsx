import { Figure } from "@/components/custom/stats/figures";
import { EntryPlayerNumber, EntryText } from "@/components/game/entry";
import { MoveType } from "@/entities/game";
import type { GamePlayerView, RallyView } from "@/lib/features/game/types";
import { scoringMoves } from "@/lib/scoring-moves";
import { FiMinus, FiPlus } from "react-icons/fi";
import { RiUserLine } from "react-icons/ri";

export const Rally = ({
  data,
  players,
  isOnPrimary,
}: {
  data: RallyView;
  players: GamePlayerView[];
  isOnPrimary?: boolean;
}) => {
  const { win, home, away } = data;
  const playerNumber = players.find((p) => p.id === home.player?.id)?.number;

  return (
    <>
      {home.type ? (
        <>
          <Figure
            data-score-badge=""
            value={home.score}
            size="sm"
            variant={win ? "primary" : "secondary"}
          />
          <Figure
            data-score-badge=""
            value={away.score}
            size="sm"
            variant={win ? "secondary" : "away"}
          />
        </>
      ) : (
        <>
          <Figure
            data-score-badge=""
            value={home.score}
            size="sm"
            variant="secondary"
          />
          <Figure
            data-score-badge=""
            value={away.score}
            size="sm"
            variant="secondary"
          />
        </>
      )}
      <EntryText
        className={isOnPrimary ? "border-primary-foreground" : "border-primary"}
      >
        {home.type ? (
          home.type !== MoveType.UNFORCED ? (
            <>
              <EntryPlayerNumber>{playerNumber}</EntryPlayerNumber>
              {scoringMoves[home.num]?.text}
              <ResultIcon isWin={win} isOnPrimary={isOnPrimary} />
            </>
          ) : (
            <>--</>
          )
        ) : (
          <EntryPlayerNumber>{playerNumber}</EntryPlayerNumber>
        )}
      </EntryText>
      <EntryText className="border-away">
        {away.type &&
          (away.type !== MoveType.UNFORCED ? (
            <>
              <span className="flex size-6 items-center justify-center rounded-full bg-away text-away-foreground narrow:size-5">
                <RiUserLine />
              </span>
              {scoringMoves[away.num]?.text}
              <ResultIcon isWin={!win} />
            </>
          ) : (
            <>--</>
          ))}
      </EntryText>
    </>
  );
};

const ResultIcon = ({
  isWin,
  isOnPrimary,
}: {
  isWin: boolean;
  isOnPrimary?: boolean;
}) => {
  const Icon = isWin ? FiPlus : FiMinus;
  const color = isOnPrimary
    ? "text-primary-foreground"
    : isWin
      ? "text-primary-text"
      : "text-away-text";

  return <Icon className={color} />;
};
