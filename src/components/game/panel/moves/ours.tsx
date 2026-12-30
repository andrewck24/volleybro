"use client";
import {
  Container,
  MOVE_CELL_CLASS,
  MoveButton,
} from "@/components/game/panel/moves";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import {
  ACTION_TEXT,
  EntryType,
  isWinnerCorrectable,
  scoringActionsAt,
  winnerOf,
  type TeamSide,
} from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import { gameActions } from "@/lib/features/game/game-slice";
import { otherSide } from "@/lib/features/game/helpers";
import type { GameDraftMode } from "@/lib/features/game/types";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
import { cn } from "@/lib/utils";
import { RiRepeat2Line } from "react-icons/ri";

const LOSERS: { loser: TeamSide; title: string; hint: string }[] = [
  { loser: "away", title: "對方失分", hint: "對方自己失誤" },
  { loser: "home", title: "我方失分", hint: "不指定球員" },
];

export const OursMoves = ({
  mode,
  isPreselecting = false,
}: {
  mode: GameDraftMode;
  isPreselecting?: boolean;
}) => {
  const dispatch = useAppDispatch();
  const { toast } = useToast();
  const id = useAppSelector((state) => state.game.id);
  const setIndex = useAppSelector((state) => state.game.setIndex);
  const { game } = useGame(id);
  const { entryDraft: draft, status } = useAppSelector(
    (state) => state.game[mode],
  );
  const set = game?.sets[setIndex];
  const editedEntry =
    mode === "editing" ? set?.entries[status.entryIndex] : undefined;
  const editedRally =
    editedEntry?.type === EntryType.RALLY ? editedEntry : undefined;
  const lockedWinner =
    set && editedRally && !isWinnerCorrectable(set, editedRally.id)
      ? winnerOf(editedRally)
      : undefined;
  const row = draft.player?.row;

  const isLocked = (winner: TeamSide) =>
    lockedWinner !== undefined && winner !== lockedWinner;

  const choose = (winner: TeamSide, onAllowed: () => void) => {
    if (isLocked(winner)) {
      toast({ ...ERROR_MESSAGES.ENTRY_WINNER_CHANGED, variant: "error" });
      return;
    }
    onAllowed();
  };

  if (!row) {
    return (
      <Container data-move-grid="home" className="grid-cols-1">
        {LOSERS.map(({ loser, title, hint }) => {
          const winner = otherSide(loser);
          const toggled = draft.loser === loser;
          return (
            <MoveButton
              key={loser}
              isOurPoint={loser === "away"}
              isScoringAction={false}
              toggled={toggled}
              onClick={() =>
                choose(winner, () =>
                  dispatch(gameActions.setEntryDraftLoser({ mode, loser })),
                )
              }
              className={cn(
                "gap-4 px-2 [&>svg]:size-8",
                isLocked(winner) && "opacity-50",
              )}
            >
              <span className="flex min-w-28 flex-col items-center gap-1">
                <span className="text-2xl leading-8">{title}</span>
                <span
                  className={cn(
                    "text-lg leading-6 font-normal",
                    !toggled && "text-foreground/60",
                  )}
                >
                  {hint}
                </span>
              </span>
            </MoveButton>
          );
        })}
      </Container>
    );
  }

  return (
    <Container data-move-grid="home">
      {scoringActionsAt(row).map((action) => {
        const winner = winnerOf({ home: { action } });
        const isPoint = winner === "home";
        return (
          <MoveButton
            key={action}
            isOurPoint={isPoint}
            isScoringAction={isPoint}
            toggled={draft.choice === action}
            onClick={() =>
              choose(winner, () =>
                dispatch(
                  gameActions.setEntryDraftChoice({
                    mode,
                    choice: action,
                    isPreselecting:
                      isPreselecting && action !== editedRally?.home?.action,
                  }),
                ),
              )
            }
            className={cn(isLocked(winner) && "opacity-50")}
          >
            {ACTION_TEXT[action]}
          </MoveButton>
        );
      })}
      <Button
        variant="secondary"
        size="lg"
        className={MOVE_CELL_CLASS}
        onClick={() =>
          dispatch(gameActions.setPanel({ mode, panel: "substitutes" }))
        }
      >
        替補
        <RiRepeat2Line />
      </Button>
    </Container>
  );
};
