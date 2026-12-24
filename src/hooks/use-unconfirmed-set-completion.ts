"use client";
import { useCallback, useState } from "react";
import { useGame } from "@/hooks/use-data";
import { EntryType, isEndedByHand } from "@/entities/game";
import {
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
  const noSessionSignalYet = sessionConfirmed === undefined;
  const coldStartUnconfirmed = noSessionSignalYet && set?.result === null;

  const attempting =
    retrying || (noSessionSignalYet && hasScheduledAttemptForSet);

  const isEndedManually =
    isEndedByHand(set?.result) || isEndedByHand(game?.result);

  const unconfirmed =
    !isEndedManually &&
    (sessionConfirmed === false ||
      coldStartUnconfirmed ||
      retrying ||
      (noSessionSignalYet && hasPendingEntryForSet));

  const retry = useCallback(async () => {
    const lastRally = set?.entries.findLast(
      (entry) => entry.type === EntryType.RALLY,
    );
    if (!lastRally) return;

    setRetrying(true);
    try {
      await queue.retrySetCompletion({ gameId, cache }, setIndex, lastRally);
    } finally {
      setRetrying(false);
    }
  }, [cache, gameId, queue, set, setIndex]);

  return { unconfirmed, attempting, retry };
}
