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
import { FiMinus, FiPlus } from "react-icons/fi";
import { RiRepeat2Line } from "react-icons/ri";

const LOSERS: { loser: TeamSide; title: string; hint: string }[] = [
  { loser: "home", title: "我方失分", hint: "不指定球員" },
  { loser: "away", title: "對方失分", hint: "對方自己失誤" },
];

export const OursMoves = ({ mode }: { mode: GameDraftMode }) => {
  const dispatch = useAppDispatch();
  const { toast } = useToast();
  const id = useAppSelector((state) => state.game.id);
  const setIndex = useAppSelector((state) => state.game.setIndex);
  const { game } = useGame(id);
  const { entryDraft: draft, status } = useAppSelector(
    (state) => state.game[mode],
  );
  const editedEntry =
    mode === "editing"
      ? game?.sets[setIndex]?.entries[status.entryIndex]
      : undefined;
  const lockedWinner =
    editedEntry?.type === EntryType.RALLY ? winnerOf(editedEntry) : undefined;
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
      <Container data-move-grid="home">
        {LOSERS.map(({ loser, title, hint }) => {
          const winner = otherSide(loser);
          const toggled = draft.loser === loser;
          const Icon = loser === "away" ? FiPlus : FiMinus;
          return (
            <MoveButton
              key={loser}
              isPoint={loser === "away"}
              toggled={toggled}
              onClick={() =>
                choose(winner, () =>
                  dispatch(gameActions.setEntryDraftLoser({ mode, loser })),
                )
              }
              className={cn(
                "flex-col px-2 [&>svg]:size-8",
                isLocked(winner) && "opacity-50",
              )}
            >
              <span className="flex flex-col items-center gap-1">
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
              <Icon />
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
        const Icon = isPoint ? FiPlus : FiMinus;
        return (
          <MoveButton
            key={action}
            isPoint={isPoint}
            toggled={draft.choice === action}
            onClick={() =>
              choose(winner, () =>
                dispatch(
                  gameActions.setEntryDraftChoice({ mode, choice: action }),
                ),
              )
            }
            className={cn(isLocked(winner) && "opacity-50")}
          >
            {ACTION_TEXT[action]}
            <Icon />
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
