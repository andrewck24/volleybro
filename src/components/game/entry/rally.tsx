import { Figure } from "@/components/custom/stats/figures";
import { EntryPlayerNumber, EntryText } from "@/components/game/entry";
import { ACTION_TEXT, winnerOf, type Score } from "@/entities/game";
import type {
  GamePlayerView,
  RallyDraftView,
  RallyView,
} from "@/lib/features/game/types";
import { FiMinus, FiPlus } from "react-icons/fi";
import { RiUserLine } from "react-icons/ri";

export const Rally = ({
  data,
  score,
  players,
}: {
  data: RallyView | RallyDraftView;
  score: Score;
  players: GamePlayerView[];
}) => {
  const { home, away } = data;
  const ours = home?.action;
  const theirs = away?.action;
  const winner =
    ours || theirs
      ? winnerOf({
          ...(ours && { home: { action: ours } }),
          ...(theirs && { away: { action: theirs } }),
        })
      : "winner" in data
        ? (data.winner ?? null)
        : null;
  const playerNumber = players.find((p) => p.id === home?.gamePlayerId)?.number;

  return (
    <>
      <Figure
        data-score-badge=""
        value={score.home}
        size="sm"
        variant={winner === "home" ? "primary" : "secondary"}
      />
      <Figure
        data-score-badge=""
        value={score.away}
        size="sm"
        variant={winner === "away" ? "away" : "secondary"}
      />
      <EntryText className="border-primary in-data-[on-primary]:border-primary-foreground">
        {!home && "--"}
        {(ours || home?.gamePlayerId) && (
          <EntryPlayerNumber isEmpty={!home?.gamePlayerId}>
            {playerNumber}
          </EntryPlayerNumber>
        )}
        {ours && (
          <>
            {ACTION_TEXT[ours]}
            {winner === "home" ? <IconWin /> : <IconLose />}
          </>
        )}
      </EntryText>
      <EntryText className="border-away">
        {!away && "--"}
        {theirs && (
          <>
            <span className="flex size-6 items-center justify-center rounded-full bg-away text-away-foreground narrow:size-5">
              <RiUserLine />
            </span>
            {ACTION_TEXT[theirs]}
            {winner === "away" ? <IconWin /> : <IconLose />}
          </>
        )}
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
