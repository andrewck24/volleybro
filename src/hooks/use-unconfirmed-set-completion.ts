"use client";
import { useCallback, useState } from "react";
import { useGame, useUser } from "@/hooks/use-data";
import { EntryType, isManuallyEnded } from "@/entities/game";
import {
  useOtherRecordersEntries,
  usePendingWriteCache,
  usePendingWriteQueue,
} from "@/hooks/use-pending-writes";
import { readSetCompletion } from "@/lib/features/game/set-completion-slice";
import { useAppSelector } from "@/lib/redux/hooks";

export function useUnconfirmedSetCompletion(gameId: string, setIndex: number) {
  const queue = usePendingWriteQueue();
  const cache = usePendingWriteCache();
  const { game } = useGame(gameId);
  const [retrying, setRetrying] = useState(false);
  const sessionConfirmed = useAppSelector((state) =>
    readSetCompletion(state.setCompletion, gameId, setIndex),
  );

  const hasScheduledAttemptForSet = useAppSelector((state) =>
    state.pendingWrites.pending.some(
      (p) =>
        p.gameId === gameId &&
        p.setIndex === setIndex &&
        p.nextAttemptAt !== null,
    ),
  );

  const hasPendingEntryForSet = useAppSelector((state) =>
    state.pendingWrites.pending.some(
      (p) => p.gameId === gameId && p.setIndex === setIndex,
    ),
  );

  const set = game?.sets[setIndex];
  const userId = useUser().user?.id;
  const otherRecordersEntries = useOtherRecordersEntries(gameId, setIndex);
  const lastRally = set?.entries.findLast(
    (entry) => entry.type === EntryType.RALLY,
  );
  const isLastRallyHeld =
    lastRally !== undefined && otherRecordersEntries.has(lastRally.id);
  const noSessionSignalYet = sessionConfirmed === undefined;
  const coldStartUnconfirmed = noSessionSignalYet && set?.result === null;

  const attempting =
    retrying || (noSessionSignalYet && hasScheduledAttemptForSet);

  const isEndedManually =
    isManuallyEnded(set?.result) || isManuallyEnded(game?.result);

  const unconfirmed =
    !isLastRallyHeld &&
    !isEndedManually &&
    (sessionConfirmed === false ||
      coldStartUnconfirmed ||
      retrying ||
      (noSessionSignalYet && hasPendingEntryForSet));

  const retry = useCallback(async () => {
    if (!lastRally || isLastRallyHeld) return;

    setRetrying(true);
    try {
      await queue.retrySetCompletion(
        { gameId, cache, userId },
        setIndex,
        lastRally,
      );
    } finally {
      setRetrying(false);
    }
  }, [cache, gameId, isLastRallyHeld, lastRally, queue, setIndex, userId]);

  return { unconfirmed, attempting, retry };
}
