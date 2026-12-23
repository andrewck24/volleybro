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
    attempt: SendAttempt,
  ): Promise<RetryOutcome<EntryWriteResponse> | undefined>;
};

export type CacheWriter = {
  apply(gameId: string, setIndex: number, entries: EntryView[]): void;
  revalidate(gameId: string): void;
};

type GameScope = { gameId: string; userId?: string; cache: CacheWriter };
export type SendAttempt = { userId: string; canSend: () => boolean };
type SendScope = GameScope & SendAttempt;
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
  const scopes = new Map<string, GameScope>();

  let currentRecorder: string | null | undefined;
  let confirmedUserId: string | undefined;
  let confirming: Promise<void> | undefined;
  let sender:
    | {
        cache: CacheWriter;
        confirm: () => Promise<string | undefined>;
        schedule: () => void;
        retain: () => () => void;
        stop: () => void;
      }
    | undefined;

  function recorder({ userId }: GameScope) {
    if (currentRecorder === null) return undefined;
    return confirmedUserId ?? userId ?? currentRecorder ?? recalledRecorder();
  }

  function forgetRecorder() {
    currentRecorder = null;
    confirmedUserId = undefined;
    confirming = undefined;
    clearStoredRecorder();
    sender?.schedule();
  }

  function writesFor(userId: string) {
    return store
      .getState()
      .pendingWrites.pending.filter((item) => isQueuedBy(item, userId));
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

  async function runFlush(game: SendScope): Promise<FlushResult> {
    const { gameId, userId, canSend } = game;
    const bySetIndex = new Map<number, PendingEntry[]>();
    for (const p of writesFor(userId)) {
      if (p.gameId !== gameId) continue;
      const items = bySetIndex.get(p.setIndex) ?? [];
      items.push(p);
      bySetIndex.set(p.setIndex, items);
    }

    let failure: FlushResult = { ok: true };
    for (const [si, queued] of bySetIndex) {
      if (!canSend()) break;
      const items = writesToSend(queued);
      if (items.length === 0) {
        const keys = queued
          .filter((p) => p.nextAttemptAt !== null)
          .map((p) => writeKey(p.entry));
        if (keys.length > 0) dispatch(pendingWritesActions.held({ keys }));
        continue;
      }
      const keys = items.map((p) => writeKey(p.entry));
      const result = await transport.send(
        gameId,
        si,
        items.map((p) => p.entry),
        game,
      );
      if (!result) break;
      if (result.ok) {
        applySuccess(
          game,
          si,
          result.value.entries,
          result.value.setCompletionConfirmed,
        );
        dispatch(pendingWritesActions.flushSucceeded({ keys }));
      } else {
        dispatch(
          pendingWritesActions.flushFailed({
            keys,
            retryable: result.retryable,
            lastError: toWriteError(result.error),
          }),
        );
        if (failure.ok) failure = { ok: false, error: result.error };
      }
    }

    return failure;
  }

  type Flight = {
    kind: "flush" | "retry" | "completion";
    isWaiting: boolean;
    result: Promise<FlushResult>;
  };
  const inFlight = new Map<string, Flight>();

  function sendInOrder(
    game: GameScope,
    kind: Flight["kind"],
    send: (scope: SendScope) => Promise<FlushResult>,
  ) {
    const { gameId } = game;
    const previous = inFlight.get(gameId);
    if (previous && previous.kind !== "completion" && kind !== "completion") {
      if (kind === "retry" && previous.isWaiting) previous.kind = "retry";
      return previous.result;
    }

    const expectedRecorder =
      confirmedUserId ?? (kind === "completion" ? game.userId : undefined);
    const flight: Flight = {
      kind,
      isWaiting: true,
      result: Promise.resolve({ ok: true }),
    };
    async function resume(): Promise<FlushResult> {
      if (confirming) await confirming;
      flight.isWaiting = false;
      const userId = confirmedUserId;
      const canSend = () => userId !== undefined && userId === confirmedUserId;
      if (
        !userId ||
        (kind === "completion" &&
          expectedRecorder !== undefined &&
          expectedRecorder !== userId)
      ) {
        return kind === "completion"
          ? {
              ok: false,
              error: new Error("The recorder is not available to retry"),
            }
          : { ok: true };
      }
      if (flight.kind === "retry") {
        dispatch(pendingWritesActions.retryRequested({ gameId, userId }));
      }
      const cache = scopes.get(gameId)?.cache ?? sender?.cache ?? game.cache;
      return send({ gameId, userId, cache, canSend });
    }

    inFlight.set(gameId, flight);
    const next = previous ? previous.result.then(resume, resume) : resume();
    flight.result = next.finally(() => {
      if (inFlight.get(gameId) === flight) inFlight.delete(gameId);
      sender?.schedule();
    });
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
      const pending = store
        .getState()
        .pendingWrites.pending.filter(
          (p) =>
            p.gameId === gameId &&
            p.setIndex === setIndex &&
            p.entry.id === rally.id,
        );
      if (pending.some((item) => !isQueuedBy(item, current.userId))) {
        return {
          ok: false,
          error: new Error(
            "The last rally has another recorder's pending write",
          ),
        };
      }
      if (pending.some((item) => item.isEdit)) return runFlush(current);

      const keys = pending.map(({ entry }) => writeKey(entry));
      const result =
        current.canSend() &&
        (await transport.send(gameId, setIndex, [original], current));
      if (!result)
        return {
          ok: false,
          error: new Error("Sending stopped before the retry"),
        };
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
    scopes.set(scope.gameId, scope);
    return () => {
      if (scopes.get(scope.gameId) === scope) scopes.delete(scope.gameId);
    };
  }

  function startSender(
    cache: CacheWriter,
    confirm: () => Promise<string | undefined>,
  ) {
    if (sender?.cache === cache && sender.confirm === confirm)
      return sender.retain();
    sender?.stop();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let mounts = 0;
    const active = { cache, confirm, schedule, retain, stop };
    sender = active;

    function retain() {
      mounts++;
      return () => {
        mounts--;
        void Promise.resolve().then(() => {
          if (mounts === 0 && sender === active) stop();
        });
      };
    }

    function flushReady(reconnected = false) {
      const userId = confirmedUserId;
      if (!userId || sender !== active) return;
      const now = Date.now();
      const games = new Set<string>();
      for (const item of writesFor(userId)) {
        if (
          reconnected ||
          (item.nextAttemptAt !== null && item.nextAttemptAt <= now)
        ) {
          games.add(item.gameId);
        }
      }
      for (const gameId of games) {
        const flight = inFlight.get(gameId);
        if (!flight || flight.kind === "completion")
          void flush({ gameId, cache });
      }
    }

    function schedule() {
      clearTimeout(timer);
      const userId = confirmedUserId;
      if (!userId || sender !== active) return;
      let earliest = Infinity;
      for (const item of writesFor(userId)) {
        const flight = inFlight.get(item.gameId);
        if (
          item.nextAttemptAt !== null &&
          (!flight || flight.kind === "completion")
        ) {
          earliest = Math.min(earliest, item.nextAttemptAt);
        }
      }
      if (earliest !== Infinity)
        timer = setTimeout(flushReady, Math.max(0, earliest - Date.now()));
    }

    function confirmRecorder(reconnected: boolean) {
      confirmedUserId = undefined;
      schedule();
      const check = confirm()
        .catch(() => undefined)
        .then((userId) => {
          if (confirming !== check) return;
          confirming = undefined;
          if (!userId) return;
          currentRecorder = confirmedUserId = userId;
          rememberRecorder(userId);
          dispatch(pendingWritesActions.sessionConfirmed({ userId }));
          if (reconnected) flushReady(true);
          schedule();
        });
      confirming = check;
    }

    const reconnect = () => confirmRecorder(true);
    const unsubscribe = store.subscribe(schedule);
    confirmRecorder(false);
    window.addEventListener("online", reconnect);
    function stop() {
      sender = undefined;
      confirming = undefined;
      confirmedUserId = undefined;
      unsubscribe();
      clearTimeout(timer);
      window.removeEventListener("online", reconnect);
    }

    return retain();
  }

  return {
    startGame,
    startSender,
    enqueue,
    flush,
    retry,
    retrySetCompletion,
    discard,
    forgetRecorder,
  };
}
