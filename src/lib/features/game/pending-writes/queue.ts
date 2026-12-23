import type { EntryType } from "@/entities/game";
import { toWriteError } from "@/lib/features/game/actions/flush-pending-writes";
import { MAX_ENTRY_BATCH_SIZE } from "@/lib/features/game/entry-batch";
import {
  isQueuedBy,
  isRejectedWrite,
  writeKey,
  writesToSend,
} from "@/lib/features/game/pending-writes";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import {
  recalledRecorder,
  rememberRecorder,
  forgetRecorder as clearStoredRecorder,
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

type GameScope = { gameId: string; userId?: string; cache: CacheWriter };
type FlushFailedPayload = Parameters<
  typeof pendingWritesActions.flushFailed
>[0];
export type FlushResult = { ok: true } | { ok: false; error: unknown };

const MAX_FLUSH_BATCH_SIZE = MAX_ENTRY_BATCH_SIZE - 1;

export function createPendingWriteQueue({
  store,
  transport,
}: {
  store: AppStore;
  transport: Transport;
}) {
  const { dispatch } = store;
  const scopes = new Map<string, GameScope>();

  let currentRecorder: string | null | undefined;

  function recorder({ userId }: GameScope) {
    if (currentRecorder === null) return undefined;
    return userId ?? currentRecorder ?? recalledRecorder();
  }

  function forgetRecorder() {
    currentRecorder = null;
    clearStoredRecorder();
  }

  function writesFor(scope: GameScope) {
    const userId = recorder(scope);
    return store
      .getState()
      .pendingWrites.pending.filter(
        (item) => item.gameId === scope.gameId && isQueuedBy(item, userId),
      );
  }

  function applySuccess(
    { gameId, cache }: GameScope,
    setIndex: number,
    entries: EntryView[],
    isConfirmed?: boolean,
  ) {
    cache.apply(gameId, setIndex, entries);
    if (isConfirmed !== undefined) {
      dispatch(
        setCompletionActions.recorded({
          gameId,
          setIndex,
          confirmed: isConfirmed,
        }),
      );
    }
  }

  function enqueue(
    game: GameScope,
    setIndex: number,
    entry: PendingEntryContent,
    isEdit: boolean,
  ) {
    dispatch(
      pendingWritesActions.enqueued({
        gameId: game.gameId,
        userId: recorder(game),
        setIndex,
        entry,
        isEdit,
      }),
    );
  }

  async function runFlush(game: GameScope): Promise<FlushResult> {
    const { gameId } = game;
    const recorderAtStart = currentRecorder;
    const bySetIndex = new Map<number, PendingEntry[]>();
    for (const p of writesFor(game)) {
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
      for (let start = 0; start < items.length; start += MAX_FLUSH_BATCH_SIZE) {
        if (currentRecorder !== recorderAtStart) break;
        const end = start + MAX_FLUSH_BATCH_SIZE;
        const batch = items.slice(start, end);
        const keys = batch.map((p) => writeKey(p.entry));
        const result = await transport.send(
          gameId,
          si,
          batch.map((p) => p.entry),
        );
        if (result.ok) {
          succeededKeys.push(...keys);
          applySuccess(
            game,
            si,
            result.value.entries,
            result.value.setCompletionConfirmed,
          );
          continue;
        }

        const lastError = toWriteError(result.error);
        failures.push({
          payload: {
            keys,
            retryable: result.retryable,
            lastError,
          },
          error: result.error,
        });
        if (!isRejectedWrite({ lastError }) || batch.some((p) => !p.isEdit)) {
          blockedKeys.push(...items.slice(end).map((p) => writeKey(p.entry)));
          break;
        }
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

  type Flight = {
    kind: "flush" | "retry" | "completion";
    isWaiting: boolean;
    result: Promise<FlushResult>;
  };
  const inFlight = new Map<string, Flight>();

  function requestRetry(game: GameScope) {
    dispatch(
      pendingWritesActions.retryRequested({
        gameId: game.gameId,
        userId: recorder(game),
      }),
    );
  }

  function sendInOrder(
    game: GameScope,
    kind: Flight["kind"],
    send: (scope: GameScope) => Promise<FlushResult>,
  ) {
    const { gameId } = game;
    const previous = inFlight.get(gameId);
    if (previous && previous.kind !== "completion" && kind !== "completion") {
      if (kind === "retry") {
        if (previous.isWaiting) previous.kind = "retry";
        else requestRetry(game);
      }
      return previous.result;
    }

    const recorderAtClick = previous
      ? recorder(scopes.get(gameId) ?? game)
      : undefined;
    function resume(): Promise<FlushResult> | FlushResult {
      flight.isWaiting = false;
      const active = scopes.get(gameId);
      const hasChangedRecorder =
        currentRecorder !== undefined && currentRecorder !== recorderAtClick;
      if (kind === "completion" && hasChangedRecorder) {
        return {
          ok: false,
          error: new Error("The recorder changed before retry"),
        };
      }
      if (
        currentRecorder === null ||
        (hasChangedRecorder &&
          (!active || recorder(active) !== currentRecorder))
      )
        return { ok: true };
      const current = active ?? { ...game, userId: recorderAtClick };
      if (flight.kind === "retry") requestRetry(current);
      return send(current);
    }

    if (!previous && kind === "retry") requestRetry(game);
    const next = previous ? previous.result.then(resume, resume) : send(game);
    const flight: Flight = {
      kind,
      isWaiting: !!previous,
      result: next.finally(() => {
        if (inFlight.get(gameId) === flight) inFlight.delete(gameId);
      }),
    };
    inFlight.set(gameId, flight);
    return flight.result;
  }

  function flush(game: GameScope) {
    return sendInOrder(game, "flush", runFlush);
  }

  function retry(game: GameScope) {
    return sendInOrder(game, "retry", runFlush);
  }

  function retrySetCompletion(
    game: GameScope,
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
    return sendInOrder(game, "completion", async (current) => {
      const result = await transport.send(gameId, setIndex, [original]);
      if (!result.ok) return { ok: false, error: result.error };
      applySuccess(
        current,
        setIndex,
        result.value.entries,
        result.value.setCompletionConfirmed ?? true,
      );
      dispatch(pendingWritesActions.flushSucceeded({ keys }));
      return { ok: true };
    });
  }

  function discard({ gameId, cache }: GameScope, entryId: string) {
    dispatch(pendingWritesActions.discarded({ gameId, entryId }));
    cache.revalidate(gameId);
  }

  function startGame(scope: GameScope) {
    const game = { ...scope };
    scopes.set(game.gameId, game);
    if (game.userId) {
      currentRecorder = game.userId;
      rememberRecorder(game.userId);
    } else if (currentRecorder === undefined) {
      currentRecorder = recalledRecorder();
    }
    const handleFlush = () => {
      if (scopes.get(game.gameId) === game) void flush(game);
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    let previous: PendingEntry[] | undefined;
    function schedule() {
      const { pending } = store.getState().pendingWrites;
      if (pending === previous) return;
      previous = pending;
      clearTimeout(timer);
      let earliest = Infinity;
      for (const item of writesFor(game)) {
        if (item.nextAttemptAt !== null)
          earliest = Math.min(earliest, item.nextAttemptAt);
      }
      if (earliest !== Infinity)
        timer = setTimeout(handleFlush, Math.max(0, earliest - Date.now()));
    }
    const unsubscribe = store.subscribe(schedule);
    schedule();
    window.addEventListener("online", handleFlush);
    return () => {
      if (scopes.get(game.gameId) === game) scopes.delete(game.gameId);
      unsubscribe();
      clearTimeout(timer);
      window.removeEventListener("online", handleFlush);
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
