"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from "react";
import { useGame, useUser } from "@/hooks/use-data";
import {
  flushPendingWrites,
  toWriteError,
} from "@/lib/features/game/actions/flush-pending-writes";
import {
  applyFlushedEntries,
  isQueuedBy,
  writeKey,
  writesToSend,
} from "@/lib/features/game/pending-writes";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import {
  recalledRecorder,
  rememberRecorder,
} from "@/lib/features/game/pending-writes-storage";
import { setCompletionActions } from "@/lib/features/game/set-completion-slice";
import type { PendingEntry } from "@/lib/features/game/types";
import { useAppDispatch, useAppSelector, useAppStore } from "@/lib/redux/hooks";

type FlushFailedPayload = Parameters<
  typeof pendingWritesActions.flushFailed
>[0];

export type FlushResult = { ok: true } | { ok: false; error: unknown };

export function usePendingWrites(gameId: string) {
  const sessionUserId = useUser().user?.id;
  useEffect(() => {
    if (sessionUserId) rememberRecorder(sessionUserId);
  }, [sessionUserId]);
  const userId = sessionUserId ?? recalledRecorder();
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const { mutate } = useGame(gameId);
  const inFlight = useRef<Promise<FlushResult> | null>(null);

  const runFlush = useCallback(async (): Promise<FlushResult> => {
    const bySetIndex = new Map<number, PendingEntry[]>();
    for (const p of store.getState().pendingWrites.pending) {
      if (p.gameId !== gameId || !isQueuedBy(p, userId)) continue;
      const items = bySetIndex.get(p.setIndex) ?? [];
      items.push(p);
      bySetIndex.set(p.setIndex, items);
    }
    if (bySetIndex.size === 0) return { ok: true };

    const succeededKeys: string[] = [];
    const blockedKeys: string[] = [];
    const failures: { payload: FlushFailedPayload; error: unknown }[] = [];

    for (const [si, queued] of bySetIndex) {
      const items = writesToSend(queued);
      if (items.length === 0) {
        blockedKeys.push(
          ...queued
            .filter((p) => p.nextAttemptAt !== null)
            .map((p) => writeKey(p.entry)),
        );
        continue;
      }
      const keys = items.map((p) => writeKey(p.entry));
      const result = await flushPendingWrites(
        gameId,
        si,
        items.map((p) => p.entry),
      );
      if (result.ok) {
        succeededKeys.push(...keys);
        mutate(
          (current) => applyFlushedEntries(current, si, result.value.entries),
          { revalidate: false },
        );
        if (result.value.setCompletionConfirmed !== undefined) {
          dispatch(
            setCompletionActions.recorded({
              gameId,
              setIndex: si,
              confirmed: result.value.setCompletionConfirmed,
            }),
          );
        }
      } else {
        failures.push({
          payload: {
            keys,
            retryable: result.retryable,
            lastError: toWriteError(result.error),
          },
          error: result.error,
        });
      }
    }

    if (succeededKeys.length > 0) {
      dispatch(pendingWritesActions.flushSucceeded({ keys: succeededKeys }));
    }
    for (const { payload } of failures) {
      dispatch(pendingWritesActions.flushFailed(payload));
    }
    if (blockedKeys.length > 0) {
      dispatch(pendingWritesActions.held({ keys: blockedKeys }));
    }

    const [firstFailure] = failures;
    return firstFailure === undefined
      ? { ok: true }
      : { ok: false, error: firstFailure.error };
  }, [dispatch, gameId, mutate, store, userId]);

  const flush = useCallback((): Promise<FlushResult> => {
    if (!inFlight.current) {
      inFlight.current = runFlush().finally(() => {
        inFlight.current = null;
      });
    }
    return inFlight.current;
  }, [runFlush]);

  const enqueue = useCallback(
    (setIndex: number, entry: PendingEntry["entry"], isEdit: boolean) => {
      dispatch(
        pendingWritesActions.enqueued({
          entry,
          gameId,
          setIndex,
          userId,
          isEdit,
        }),
      );
    },
    [dispatch, gameId, userId],
  );

  const retry = useCallback((): Promise<FlushResult> => {
    dispatch(pendingWritesActions.retryRequested({ gameId, userId }));
    return flush();
  }, [dispatch, flush, gameId, userId]);

  const discard = useCallback(
    (entryId: string) => {
      dispatch(pendingWritesActions.discarded({ gameId, entryId }));
      void mutate();
    },
    [dispatch, gameId, mutate],
  );

  const earliestNextAttempt = useAppSelector((state) => {
    const due = state.pendingWrites.pending
      .filter(
        (p) =>
          p.gameId === gameId &&
          isQueuedBy(p, userId) &&
          p.nextAttemptAt !== null,
      )
      .map((p) => p.nextAttemptAt as number);
    return due.length === 0 ? null : Math.min(...due);
  });

  useEffect(() => {
    if (earliestNextAttempt === null) return;
    const delay = Math.max(0, earliestNextAttempt - Date.now());
    const timer = setTimeout(() => void flush(), delay);
    return () => clearTimeout(timer);
  }, [earliestNextAttempt, flush]);

  useEffect(() => {
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [flush]);

  return { enqueue, flush, retry, discard };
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
