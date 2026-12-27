import { Figure } from "@/components/custom/stats/figures";
import { EntryPlayerNumber, EntryText } from "@/components/game/entry";
import { MoveType } from "@/entities/game";
import type { GamePlayerView, RallyView } from "@/lib/features/game/types";
import { scoringMoves } from "@/entities/scoring-moves";
import { FiMinus, FiPlus } from "react-icons/fi";
import { RiUserLine } from "react-icons/ri";

export const Rally = ({
  data,
  players,
}: {
  data: RallyView;
  players: GamePlayerView[];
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
      <EntryText className="border-primary in-data-[on-primary]:border-primary-foreground">
        {home.type ? (
          home.type !== MoveType.UNFORCED ? (
            <>
              <EntryPlayerNumber>{playerNumber}</EntryPlayerNumber>
              {scoringMoves[home.num]?.text}
              {home.type && (win ? <IconWin /> : <IconLose />)}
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
              {win ? <IconLose /> : <IconWin />}
            </>
          ) : (
            <>--</>
          ))}
      </EntryText>
    </>
  );
};

const IconWin = () => (
  <FiPlus
    role="img"
    aria-label="得分"
    className="text-primary-text in-data-[on-primary]:text-primary-foreground"
  />
);

const IconLose = () => (
  <FiMinus
    role="img"
    aria-label="失分"
    className="text-away-text in-data-[on-primary]:text-primary-foreground"
  />
);
