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
  OPPONENT_FAULTS,
  scoringActionsAt,
  winnerOf,
  type ScoringAction,
} from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import { gameActions } from "@/lib/features/game/game-slice";
import type { GameDraftMode } from "@/lib/features/game/types";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
import { cn } from "@/lib/utils";
import { FiMinus, FiPlus } from "react-icons/fi";
import { RiRepeat2Line } from "react-icons/ri";

const ERROR_CELL_CLASS = "justify-between gap-1 px-3 py-0.5 leading-tight";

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
  const side = row ? "home" : "away";
  const actions = row ? scoringActionsAt(row) : OPPONENT_FAULTS;

  const onOursClick = (action: ScoringAction, isLocked: boolean) => {
    if (isLocked) {
      toast({ ...ERROR_MESSAGES.ENTRY_WINNER_CHANGED, variant: "error" });
      return;
    }
    dispatch(
      gameActions.setEntryDraftChoice({ mode, choice: { side, action } }),
    );
  };

  return (
    <Container
      data-move-grid="home"
      className={row ? undefined : "auto-rows-[minmax(44px,1fr)]"}
    >
      {actions.map((action) => {
        const winner = winnerOf({ [side]: { action } });
        const isPoint = winner === "home";
        const isLocked = lockedWinner !== undefined && winner !== lockedWinner;
        const text = ACTION_TEXT[action];
        const Icon = isPoint ? FiPlus : FiMinus;
        return (
          <MoveButton
            key={action}
            isPoint={isPoint}
            toggled={
              draft.choice?.side === side && draft.choice.action === action
            }
            onClick={() => onOursClick(action, isLocked)}
            className={cn(!row && ERROR_CELL_CLASS, isLocked && "opacity-50")}
            {...(!row && { "aria-label": `對方${text}失誤` })}
          >
            {!row ? (
              <>
                <span className="flex flex-col items-start text-left">
                  <span>對方</span>
                  <span>{text}失誤</span>
                </span>
                <Icon className="size-6" />
              </>
            ) : (
              <>
                {text}
                <Icon />
              </>
            )}
          </MoveButton>
        );
      })}
      {row && (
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
      )}
    </Container>
  );
};
