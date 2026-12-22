import type { EntryType } from "@/entities/game";
import { toWriteError } from "@/lib/features/game/actions/flush-pending-writes";
import {
  isQueuedBy,
  writeKey,
  writesToSend,
} from "@/lib/features/game/pending-writes";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import {
  recalledRecorder,
  rememberRecorder,
  forgetRecorder,
} from "@/lib/features/game/pending-writes-storage";
import { setCompletionActions } from "@/lib/features/game/set-completion-slice";
import type {
  EntryView,
  EntryWriteResponse,
  PendingEntry,
  PendingEntryContent,
} from "@/lib/features/game/types";
import type { AppStore } from "@/lib/redux/store";
import type { RetryOutcome } from "@/lib/retry";

type Transport = {
  send(
    gameId: string,
    setIndex: number,
    entries: PendingEntryContent[],
  ): Promise<RetryOutcome<EntryWriteResponse>>;
};

export type CacheWriter = {
  apply(gameId: string, setIndex: number, entries: EntryView[]): void;
  revalidate(gameId: string): void;
};

type Game = { gameId: string; userId?: string; cache: CacheWriter };
type FlushFailedPayload = Parameters<
  typeof pendingWritesActions.flushFailed
>[0];
export type FlushResult = { ok: true } | { ok: false; error: unknown };

export function createPendingWriteQueue({
  store,
  transport,
}: {
  store: AppStore;
  transport: Transport;
}) {
  const { dispatch } = store;

  function apply(
    { gameId, cache }: Game,
    setIndex: number,
    entries: EntryView[],
    confirmed?: boolean,
  ) {
    cache.apply(gameId, setIndex, entries);
    if (confirmed !== undefined) {
      dispatch(setCompletionActions.recorded({ gameId, setIndex, confirmed }));
    }
  }

  function enqueue(
    { gameId, userId }: Game,
    setIndex: number,
    entry: PendingEntryContent,
    isEdit: boolean,
  ) {
    dispatch(
      pendingWritesActions.enqueued({
        gameId,
        userId: userId ?? recalledRecorder(),
        setIndex,
        entry,
        isEdit,
      }),
    );
  }

  async function runFlush(game: Game): Promise<FlushResult> {
    const { gameId } = game;
    const userId = game.userId ?? recalledRecorder();
    const bySetIndex = new Map<number, PendingEntry[]>();
    for (const p of store.getState().pendingWrites.pending) {
      if (p.gameId !== gameId || !isQueuedBy(p, userId)) continue;
      const items = bySetIndex.get(p.setIndex) ?? [];
      items.push(p);
      bySetIndex.set(p.setIndex, items);
    }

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
      const result = await transport.send(
        gameId,
        si,
        items.map((p) => p.entry),
      );
      if (result.ok) {
        succeededKeys.push(...keys);
        apply(
          game,
          si,
          result.value.entries,
          result.value.setCompletionConfirmed,
        );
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
  }

  type Flight = { kind: "flush" | "completion"; result: Promise<FlushResult> };
  const inFlight = new Map<string, Flight>();

  function sendInOrder(
    gameId: string,
    kind: Flight["kind"],
    send: () => Promise<FlushResult>,
  ) {
    const previous = inFlight.get(gameId);
    if (kind === "flush" && previous?.kind === "flush") return previous.result;
    const next = previous ? previous.result.then(send) : send();
    const result = next.finally(() => {
      if (inFlight.get(gameId)?.result === result) inFlight.delete(gameId);
    });
    inFlight.set(gameId, { kind, result });
    return result;
  }

  function flush(game: Game) {
    return sendInOrder(game.gameId, "flush", () => runFlush(game));
  }

  function retrySetCompletion(
    game: Game,
    setIndex: number,
    rally: Extract<EntryView, { type: EntryType.RALLY }> & { at?: string },
  ) {
    const { gameId } = game;
    const keys = store
      .getState()
      .pendingWrites.pending.filter(
        (p) => p.gameId === gameId && p.entry.id === rally.id,
      )
      .map((p) => writeKey(p.entry));
    const {
      recordedBy: _recordedBy,
      recordedAt,
      at,
      editedBy: _editedBy,
      editedAt: _editedAt,
      ...entry
    } = rally;
    const original = {
      ...entry,
      at: recordedAt ?? at ?? new Date().toISOString(),
    };
    return sendInOrder(gameId, "completion", async () => {
      const result = await transport.send(gameId, setIndex, [original]);
      if (!result.ok) return { ok: false, error: result.error };
      apply(
        game,
        setIndex,
        result.value.entries,
        result.value.setCompletionConfirmed ?? true,
      );
      dispatch(pendingWritesActions.flushSucceeded({ keys }));
      return { ok: true };
    });
  }

  function retry(game: Game) {
    dispatch(
      pendingWritesActions.retryRequested({
        gameId: game.gameId,
        userId: game.userId ?? recalledRecorder(),
      }),
    );
    return flush(game);
  }

  function discard({ gameId, cache }: Game, entryId: string) {
    dispatch(pendingWritesActions.discarded({ gameId, entryId }));
    cache.revalidate(gameId);
  }

  function startGame(game: Game) {
    if (game.userId) rememberRecorder(game.userId);
    const triggerFlush = () => void flush(game);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let previous: PendingEntry[] | undefined;
    function schedule() {
      const { pending } = store.getState().pendingWrites;
      if (pending === previous) return;
      previous = pending;
      clearTimeout(timer);
      const userId = game.userId ?? recalledRecorder();
      let earliest = Infinity;
      for (const item of pending) {
        if (
          item.gameId === game.gameId &&
          isQueuedBy(item, userId) &&
          item.nextAttemptAt !== null
        ) {
          earliest = Math.min(earliest, item.nextAttemptAt);
        }
      }
      if (earliest !== Infinity)
        timer = setTimeout(triggerFlush, Math.max(0, earliest - Date.now()));
    }
    const unsubscribe = store.subscribe(schedule);
    schedule();
    window.addEventListener("online", triggerFlush);
    return () => {
      unsubscribe();
      clearTimeout(timer);
      window.removeEventListener("online", triggerFlush);
    };
  }

  return {
    startGame,
    enqueue,
    flush,
    retry,
    retrySetCompletion,
    discard,
    forgetRecorder,
  };
}
