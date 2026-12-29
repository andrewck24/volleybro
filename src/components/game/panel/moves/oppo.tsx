"use client";
import { Container, MoveButton } from "@/components/game/panel/moves";
import { useToast } from "@/components/ui/use-toast";
import { useGame } from "@/hooks/use-data";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import {
  ACTION_TEXT,
  EntryType,
  type EntryIdentity,
  winnerOf,
} from "@/entities/game";
import { gameActions } from "@/lib/features/game/game-slice";
import {
  applyEntry,
  causesOf,
  deriveEntryPhase,
  draftSides,
  rallyOfDraft,
} from "@/lib/features/game/helpers";
import { useEntryRecording } from "@/lib/features/game/hooks/use-entry-recording";
import type {
  GameDraftMode,
  GameView,
  RallyView,
} from "@/lib/features/game/types";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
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

export const OppoMoves = ({ mode }: { mode: GameDraftMode }) => {
  const dispatch = useAppDispatch();
  const { entryDraft: draft } = useAppSelector((state) => state.game[mode]);

  const { choice, cause: chosen } = draft;
  const isPoint = winnerOf(draftSides(draft)) === "away";

  return (
    <Container data-move-grid="away" className="grid-cols-1">
      {(choice ? causesOf(choice) : []).map((cause) => (
        <MoveButton
          key={`${cause.side}-${cause.action}`}
          isPoint={isPoint}
          toggled={
            chosen?.side === cause.side && chosen.action === cause.action
          }
          onClick={() =>
            dispatch(gameActions.setEntryDraftCause({ mode, cause }))
          }
        >
          {cause.side === "home"
            ? `我方${ACTION_TEXT[cause.action]}失誤`
            : `對方${ACTION_TEXT[cause.action]}`}
          {isPoint ? <FiPlus /> : <FiMinus />}
        </MoveButton>
      ))}
    </Container>
  );
};
