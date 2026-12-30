"use client";
import { createContext, useContext, useEffect, useMemo } from "react";
import { useSWRConfig } from "swr";
import { useUser } from "@/hooks/use-data";
import {
  apiClient,
  ApiClientError,
  UNAUTHORIZED_STATUS,
} from "@/lib/api/api-client";
import { flushPendingWrites } from "@/lib/features/game/actions/flush-pending-writes";
import { withKnownEntries } from "@/lib/features/game/helpers";
import {
  applyFlushedEntries,
  isQueuedBy,
} from "@/lib/features/game/pending-writes";
import {
  createPendingWriteQueue,
  type CacheWriter,
} from "@/lib/features/game/pending-writes/queue";
import type { GameView, PendingEntryContent } from "@/lib/features/game/types";
import { useAppSelector, useAppStore } from "@/lib/redux/hooks";
import type { AppStore } from "@/lib/redux/store";

const queues = new WeakMap<
  AppStore,
  ReturnType<typeof createPendingWriteQueue>
>();

export function usePendingWriteQueue() {
  const store = useAppStore();
  let queue = queues.get(store);
  if (!queue) {
    queue = createPendingWriteQueue({
      store,
      transport: { send: flushPendingWrites },
    });
    queues.set(store, queue);
  }
  return queue;
}

const READ_BACK_LIMIT_MS = 5_000;

export function usePendingWriteCache() {
  const { cache, mutate } = useSWRConfig();
  return useMemo<CacheWriter>(
    () => ({
      apply(gameId, setIndex, entries) {
        const key = `/api/games/${gameId}`;
        const state = cache.get(key);
        if (!state) return;
        if (state.data !== undefined) {
          const known = state.data as GameView;
          const applied = applyFlushedEntries(known, setIndex, entries);
          const isMatchOpened = applied?.result !== known.result;
          void mutate<GameView>(
            key,
            (current) => applyFlushedEntries(current, setIndex, entries),
            { revalidate: Boolean(state.isValidating) || isMatchOpened },
          );
        } else if (state.isValidating) {
          void mutate(key);
        }
      },
      revalidate(gameId) {
        void mutate(`/api/games/${gameId}`);
      },
      async read(gameId) {
        const key = `/api/games/${gameId}`;
        try {
          const saved = await apiClient<GameView>(
            key,
            undefined,
            READ_BACK_LIMIT_MS,
          );
          await mutate<GameView>(
            key,
            (known) => withKnownEntries(saved, known),
            { revalidate: false },
          );
          return saved;
        } catch (error) {
          if (
            error instanceof ApiClientError &&
            error.status === UNAUTHORIZED_STATUS
          )
            throw error;
          return undefined;
        }
      },
    }),
    [cache, mutate],
  );
}

export function useOtherRecordersEntries(gameId: string, setIndex: number) {
  const userId = useUser().user?.id;
  const pending = useAppSelector((state) => state.pendingWrites.pending);
  return useMemo(
    () =>
      new Set(
        pending
          .filter(
            (item) =>
              item.gameId === gameId &&
              item.setIndex === setIndex &&
              !isQueuedBy(item, userId),
          )
          .map(({ entry }) => entry.id),
      ),
    [gameId, pending, setIndex, userId],
  );
}

export function usePendingWrites(gameId: string) {
  const userId = useUser().user?.id;
  const queue = usePendingWriteQueue();
  const cache = usePendingWriteCache();
  const game = useMemo(
    () => ({ gameId, userId, cache }),
    [gameId, userId, cache],
  );
  useEffect(() => queue.startGame(game), [queue, game]);

  return useMemo(
    () => ({
      enqueue: (
        setIndex: number,
        entry: PendingEntryContent,
        isEdit: boolean,
      ) => queue.enqueue(game, setIndex, entry, isEdit),
      sendNow: (setIndex: number, entry: PendingEntryContent) =>
        queue.sendNow(game, setIndex, entry),
      flush: () => queue.flush(game),
      retry: () => queue.retry(game),
      discard: (entryId: string) => queue.discard(game, entryId),
    }),
    [queue, game],
  );
}

export type PendingWritesApi = ReturnType<typeof usePendingWrites>;

export const PendingWritesContext = createContext<PendingWritesApi | null>(
  null,
);

export function usePendingWritesContext(): PendingWritesApi {
  const context = useContext(PendingWritesContext);
  if (!context) {
    throw new Error(
      "usePendingWritesContext must be used within a PendingWritesContext.Provider",
    );
  }
  return context;
}
