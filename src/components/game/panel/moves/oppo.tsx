"use client";
import { Container, MoveButton } from "@/components/game/panel/moves";
import { useToast } from "@/components/ui/use-toast";
import { useGame } from "@/hooks/use-data";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import {
  ACTION_TEXT,
  EntryType,
  isPointAction,
  type EntryIdentity,
  type ScoringAction,
} from "@/entities/game";
import { gameActions } from "@/lib/features/game/game-slice";
import {
  applyEntry,
  causesOf,
  deriveEntryPhase,
  playerlessCausesOf,
  rallyOfDraft,
} from "@/lib/features/game/helpers";
import { useEntryRecording } from "@/lib/features/game/hooks/use-entry-recording";
import type {
  GameDraftMode,
  GameView,
  RallyView,
  SideAction,
} from "@/lib/features/game/types";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
import { cn } from "@/lib/utils";
import { FiMinus, FiPlus } from "react-icons/fi";

export const useSubmitEntryDraft = (gameId: string, mode: GameDraftMode) => {
  const dispatch = useAppDispatch();
  const { toast } = useToast();
  const setIndex = useAppSelector((state) => state.game.setIndex);
  const {
    status: { entryIndex },
    entryDraft: draft,
  } = useAppSelector((state) => state.game[mode]);
  const { game } = useGame(gameId);
  const { record, edit } = useEntryRecording(gameId, setIndex);

  return async () => {
    const rally = rallyOfDraft(draft);
    if (!game?.sets[setIndex] || !rally) return;
    const content = { type: EntryType.RALLY as const, ...rally };
    const phaseOf = (entry: RallyView & EntryIdentity) =>
      deriveEntryPhase(game, setIndex, entryIndex, entry);
    const apply = (target: GameView, entry: RallyView & EntryIdentity) => ({
      game: applyEntry(target, setIndex, entry),
    });

    if (mode === "general") {
      const result = record(content, apply);
      if (result.status === "recorded")
        dispatch(gameActions.confirmEntryDraftRally(phaseOf(result.entry)));
      return;
    }

    if (game.sets[setIndex]?.entries[entryIndex]?.type !== EntryType.RALLY) {
      toast({ ...ERROR_MESSAGES.ENTRY_TYPE_CHANGED, variant: "error" });
      return;
    }
    await edit(content, apply);
  };
};

const STACKED_CELL_CLASS = "justify-between gap-1 px-3 py-0.5 leading-tight";

const labelOf = ({ side, action }: SideAction) => {
  if (side === "home") return `我方${ACTION_TEXT[action]}失誤`;
  return isPointAction(action)
    ? `對方${ACTION_TEXT[action]}`
    : `對方${ACTION_TEXT[action]}失誤`;
};

const causeLabelOf = (choice: ScoringAction | null, cause: SideAction) =>
  choice && cause.side === "away"
    ? `對方${ACTION_TEXT[cause.action]}`
    : labelOf(cause);

export const OppoMoves = ({ mode }: { mode: GameDraftMode }) => {
  const dispatch = useAppDispatch();
  const { entryDraft: draft } = useAppSelector((state) => state.game[mode]);

  const { choice, loser, cause: chosen } = draft;
  const causes = choice
    ? causesOf(choice)
    : loser
      ? playerlessCausesOf(loser)
      : [];
  const isPoint = choice ? !isPointAction(choice) : loser === "away";
  const isStacked = !choice && loser === "away";
  const Icon = isPoint ? FiPlus : FiMinus;

  return (
    <Container
      data-move-grid="away"
      className={cn(!isStacked && "grid-cols-1")}
    >
      {causes.map((cause) => {
        const label = causeLabelOf(choice, cause);
        return (
          <MoveButton
            key={`${cause.side}-${cause.action}`}
            isPoint={isPoint}
            toggled={
              chosen?.side === cause.side && chosen.action === cause.action
            }
            onClick={() =>
              dispatch(gameActions.setEntryDraftCause({ mode, cause }))
            }
            className={cn(isStacked && STACKED_CELL_CLASS)}
            {...(isStacked && { "aria-label": label })}
          >
            {isStacked ? (
              <>
                <span className="flex flex-col items-start text-left">
                  <span>{label.slice(0, 2)}</span>
                  <span>{label.slice(2)}</span>
                </span>
                <Icon className="size-6" />
              </>
            ) : (
              <>
                {label}
                <Icon />
              </>
            )}
          </MoveButton>
        );
      })}
    </Container>
  );
};
