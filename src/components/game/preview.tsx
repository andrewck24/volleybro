"use client";
import { Entry } from "@/components/game/entry";
import { Spinner } from "@/components/ui/spinner";
import { EntryType, scoreAfter, type Score } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import {
  draftSides,
  draftWinner,
  isDraftSubmittable,
} from "@/lib/features/game/helpers";
import {
  isPendingWrite,
  unscheduledWrite,
} from "@/lib/features/game/pending-writes";
import type {
  EntryView,
  GamePlayerView,
  GameDraftMode,
  RallyDraftView,
} from "@/lib/features/game/types";
import { useAppSelector } from "@/lib/redux/hooks";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { RiSendPlaneLine } from "react-icons/ri";

export type PreviewCardProps = {
  hasPreview: true;
  entry?: EntryView | RallyDraftView;
  score: Score;
  previousEntry?: EntryView;
  previousScore: Score;
  players: GamePlayerView[];
  isEditing?: boolean;
  isComplete?: boolean;
  isPulsing?: boolean;
};

type PreviewCardComponentProps = Omit<PreviewCardProps, "hasPreview"> & {
  writing?: boolean;
  hasFailedWrite?: boolean;
  onSubmit?: () => void;
  onExpand?: () => void;
  className?: string;
};

export const PreviewCard = ({
  entry,
  score,
  previousEntry,
  previousScore,
  players,
  isEditing,
  isPulsing,
  isComplete,
  writing,
  hasFailedWrite,
  onSubmit,
  onExpand,
  className,
}: PreviewCardComponentProps) => {
  const [frozen, setFrozen] = useState(false);
  const [flashing, setFlashing] = useState(false);

  useEffect(() => {
    if (!flashing) return;
    const id = setTimeout(() => setFlashing(false), 500);
    return () => clearTimeout(id);
  }, [flashing]);

  const showSendAffordance = Boolean(
    isEditing && isComplete && !writing && (hasFailedWrite || !frozen),
  );

  const handleClick = () => {
    if (writing) return;
    if (showSendAffordance) {
      setFrozen(true);
      setFlashing(true);
      onSubmit?.();
      return;
    }
    if (!isEditing && !hasFailedWrite) onExpand?.();
  };

  const isPreviousShown =
    frozen && !writing && !hasFailedWrite && previousEntry !== undefined;

  return (
    <div
      data-testid="preview-card"
      className={cn("grid w-full grid-cols-1", className)}
    >
      <div
        data-testid="preview-trigger"
        data-base-ui-swipe-ignore="x"
        data-on-primary={showSendAffordance ? "" : undefined}
        onClick={handleClick}
        className={cn(isPulsing && !frozen && "animate-pulse duration-1000")}
      >
        <Entry
          entry={isPreviousShown ? previousEntry : entry}
          score={isPreviousShown ? previousScore : score}
          players={players}
          className={cn(
            "transition-colors duration-500",
            showSendAffordance && "bg-primary text-primary-foreground",
            flashing && "bg-primary/30",
          )}
          trailingIcon={
            writing ? (
              <Spinner
                role="status"
                aria-label="送出中"
                className="text-muted-foreground"
              />
            ) : showSendAffordance ? (
              <RiSendPlaneLine
                role="img"
                aria-label="送出"
                className="text-primary-foreground"
              />
            ) : null
          }
        />
      </div>
    </div>
  );
};

export const useEntryDraftPreview = (gameId: string, mode: GameDraftMode) => {
  const { game } = useGame(gameId);
  const setIndex = useAppSelector((state) => state.game.setIndex);
  const {
    entryDraft: draft,
    status: { isSetInProgress, entryIndex, scores },
  } = useAppSelector((state) => state.game[mode]);

  if (!game || !isSetInProgress) return { hasPreview: false as const };

  const { players } = game.teams.home;
  const previousEntry =
    entryIndex > 0 ? game.sets[setIndex]?.entries[entryIndex - 1] : undefined;
  const isEditing =
    mode === "editing" ||
    draft.player !== null ||
    draft.loser !== null ||
    draft.choice !== null;

  const identity = { id: draft.id, seq: draft.seq };
  const winner = draftWinner(draft);
  const draftRally: RallyDraftView = {
    type: EntryType.RALLY,
    ...identity,
    ...(draft.player && { home: { gamePlayerId: draft.player.id } }),
    ...draftSides(draft),
    ...(winner && { winner }),
  };
  const draftEntry: EntryView | RallyDraftView | undefined = draft.substitution
    ? { type: EntryType.SUBSTITUTION, ...identity, ...draft.substitution }
    : draft.timeout
      ? { type: EntryType.TIMEOUT, ...identity, ...draft.timeout }
      : draft.challenge
        ? { type: EntryType.CHALLENGE, ...identity, ...draft.challenge }
        : isEditing
          ? draftRally
          : previousEntry;

  const entry = isEditing || entryIndex === 0 ? draftEntry : previousEntry;

  if (!entry) return { hasPreview: false as const };

  return {
    hasPreview: true as const,
    entry,
    score: winner ? scoreAfter(scores, winner) : scores,
    previousEntry,
    previousScore: scores,
    players,
    isEditing,
    isComplete: isDraftSubmittable(draft),
    entryIndex,
  };
};

export const GamePreview = ({
  gameId,
  mode,
  onSubmit,
  onExpandDrawer,
  className,
}: {
  gameId: string;
  mode: GameDraftMode;
  onSubmit?: () => void;
  onExpandDrawer?: () => void;
  className?: string;
}) => {
  const pendingWrites = useAppSelector((state) => state.pendingWrites);
  const editWriteKey = useAppSelector((state) =>
    mode === "editing" ? state.game.editing.editWriteKey : null,
  );
  const preview = useEntryDraftPreview(gameId, mode);
  if (!preview.hasPreview) return null;
  const {
    entry,
    score,
    previousEntry,
    previousScore,
    players,
    isEditing,
    isComplete,
    entryIndex,
  } = preview;

  const writing = isPendingWrite(pendingWrites, editWriteKey);
  const hasFailedWrite =
    unscheduledWrite(pendingWrites, editWriteKey) !== undefined;

  return (
    <PreviewCard
      key={entryIndex}
      entry={entry}
      score={score}
      previousEntry={previousEntry}
      previousScore={previousScore}
      players={players}
      isEditing={isEditing}
      isPulsing={isEditing && !isComplete}
      isComplete={isComplete}
      writing={writing}
      hasFailedWrite={hasFailedWrite}
      onSubmit={onSubmit}
      onExpand={onExpandDrawer}
      className={className}
    />
  );
};
