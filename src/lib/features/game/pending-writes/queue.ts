import { ApiClientError, UNAUTHORIZED_STATUS } from "@/lib/api/api-client";
import type { EntryType } from "@/entities/game";
import { toWriteError } from "@/lib/features/game/actions/flush-pending-writes";
import {
  isQueuedBy,
  isRejectedCreation,
  isRejectedWrite,
  isRetryableStatus,
  writeKey,
  writesToSend,
} from "@/lib/features/game/pending-writes";
import { restorePendingWrites } from "@/lib/features/game/pending-writes-persistence";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import {
  localStoragePendingWrites,
  recalledRecorder,
  rememberRecorder,
  forgetRecorder as clearStoredRecorder,
} from "@/lib/features/game/pending-writes-storage";
import {
  isPausedForSignOut,
  pauseOtherSenders,
  waitForOtherWriteRequests,
  watchSignOutPause,
} from "@/lib/features/game/pending-writes/sign-out-barrier";
import { setCompletionActions } from "@/lib/features/game/set-completion-slice";
import type {
  EntryView,
  EntryWriteResponse,
  GameView,
  PendingEntry,
  PendingEntryContent,
} from "@/lib/features/game/types";
import type { AppStore } from "@/lib/redux/store";
import type { RetryOutcome } from "@/shared/retry";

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
  read(gameId: string): Promise<GameView | undefined>;
};

type GameScope = { gameId: string; userId?: string; cache: CacheWriter };
export type SendAttempt = {
  userId: string;
  canSend: () => boolean;
  signal: AbortSignal;
};
type SendScope = GameScope & SendAttempt;
export type FlushResult = { ok: true } | { ok: false; error: unknown };
export type DirectSendResult =
  | { status: "saved" }
  | { status: "unreachable" | "blocked" | "signed-out" }
  | { status: "refused"; reason: string };

const SESSION_REQUIRED = new ApiClientError("No signed-in recorder", {
  status: UNAUTHORIZED_STATUS,
  code: "AUTHENTICATION",
  reason: "SESSION_REQUIRED",
});
const SESSION_UNREACHABLE = new ApiClientError(
  "Could not confirm the recorder",
  {
    status: 503,
    code: "TRANSIENT",
    reason: "NETWORK_ERROR",
  },
);

const SIGN_OUT_WAIT_MS = 10_000;
const DIRECT_SEND_LIMIT_MS = 15_000;

function waitAtMost(task: Promise<unknown>, limitMs = SIGN_OUT_WAIT_MS) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, limitMs);
  });
  return Promise.race([task, deadline]).finally(() => clearTimeout(timer));
}

function directFailure(error: unknown): DirectSendResult {
  if (!(error instanceof ApiClientError) || isRetryableStatus(error.status))
    return { status: "unreachable" };
  return error.status === UNAUTHORIZED_STATUS
    ? { status: "signed-out" }
    : { status: "refused", reason: error.reason };
}

export type PendingSignOut = {
  count: () => Promise<number>;
  send: () => Promise<number>;
  settle: () => Promise<void>;
  release: () => void;
};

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
  let confirming: Promise<ApiClientError | undefined> | undefined;
  let sender:
    | {
        cache: CacheWriter;
        confirm: () => Promise<string | undefined>;
        schedule: () => void;
        refresh: (reconnected: boolean) => Promise<ApiClientError | undefined>;
        retain: () => () => void;
        stop: () => void;
      }
    | undefined;

  let signOutPause: ReturnType<typeof pauseOtherSenders> | undefined;

  function recorder({ userId }: Pick<GameScope, "userId">) {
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
    const userId = recorder(game);
    if (
      isEdit &&
      store
        .getState()
        .pendingWrites.pending.some(
          (item) =>
            item.gameId === game.gameId &&
            item.setIndex === setIndex &&
            item.entry.id === entry.id &&
            !isQueuedBy(item, userId),
        )
    )
      return false;
    dispatch(
      pendingWritesActions.enqueued({
        gameId: game.gameId,
        userId,
        setIndex,
        entry,
        isEdit,
      }),
    );
    return true;
  }

  function sessionWrites() {
    return confirmedUserId
      ? writesFor(confirmedUserId)
      : store.getState().pendingWrites.pending;
  }

  function groupWrites(writes: PendingEntry[]) {
    const games = new Map<string, Map<number, PendingEntry[]>>();
    for (const item of writes) {
      const sets = games.get(item.gameId) ?? new Map<number, PendingEntry[]>();
      const entries = sets.get(item.setIndex) ?? [];
      entries.push(item);
      sets.set(item.setIndex, entries);
      games.set(item.gameId, sets);
    }
    return games;
  }

  function sendableWrites(queued: PendingEntry[]) {
    const items = writesToSend(queued);
    if (items.length === 0) {
      const keys = queued
        .filter((item) => item.nextAttemptAt !== null)
        .map((item) => writeKey(item.entry));
      if (keys.length > 0) dispatch(pendingWritesActions.held({ keys }));
    }
    return items;
  }

  function recordSessionFailure(
    gameId: string,
    error: ApiClientError,
    dueAt?: number,
  ) {
    const queued = sessionWrites().filter((item) => item.gameId === gameId);
    const owners = new Set(queued.map((item) => item.userId));
    const keys = [...owners].flatMap((owner) => {
      const sets = groupWrites(
        queued.filter((item) => item.userId === owner),
      ).get(gameId);
      return Array.from(sets?.values() ?? []).flatMap((entries) =>
        sendableWrites(entries)
          .filter(
            (item) =>
              dueAt === undefined ||
              (item.nextAttemptAt !== null && item.nextAttemptAt <= dueAt),
          )
          .map((item) => writeKey(item.entry)),
      );
    });
    if (keys.length > 0)
      dispatch(
        pendingWritesActions.flushFailed({
          keys,
          retryable: isRetryableStatus(error.status),
          lastError: toWriteError(error),
        }),
      );
  }

  function writesBefore(entry: PendingEntryContent, queued: PendingEntry[]) {
    return queued.some(
      (item) => item.entry.id === entry.id && isRejectedCreation(item),
    )
      ? queued.filter((item) => item.entry.seq < entry.seq)
      : queued;
  }

  async function runFlush(
    game: SendScope,
    only?: { setIndex: number; before: PendingEntryContent },
  ): Promise<FlushResult> {
    const { gameId, userId, canSend } = game;
    const bySetIndex = groupWrites(writesFor(userId)).get(gameId);
    if (!bySetIndex) return { ok: true };

    let failure: FlushResult = { ok: true };
    for (const [si, queued] of bySetIndex) {
      if (only && si !== only.setIndex) continue;
      if (!canSend()) break;
      const items = sendableWrites(
        only ? writesBefore(only.before, queued) : queued,
      );
      if (items.length === 0) continue;
      const keys = items.map((p) => writeKey(p.entry));
      const result = await transport.send(
        gameId,
        si,
        items.map((p) => p.entry),
        game,
      );
      if (!result) break;
      if (result.ok) {
        if (currentRecorder === userId) {
          applySuccess(
            game,
            si,
            result.value.entries,
            result.value.setCompletionConfirmed,
          );
        }
        dispatch(pendingWritesActions.flushSucceeded({ keys }));
      } else if (canSend()) {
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
    kind: "flush" | "retry" | "completion" | "drain";
    isWaiting: boolean;
    stop: () => void;
    result: Promise<FlushResult>;
  };
  const inFlight = new Map<string, Flight>();

  function sendInOrder(
    game: GameScope,
    kind: Flight["kind"],
    send: (scope: SendScope) => Promise<FlushResult>,
    drain?: { userId: string; isActive: () => boolean },
    dueAt?: number,
  ) {
    const { gameId } = game;
    const previous = inFlight.get(gameId);
    if (
      previous &&
      previous.kind !== "completion" &&
      kind !== "completion" &&
      kind !== "drain"
    ) {
      if (kind === "retry" && previous.isWaiting) previous.kind = "retry";
      return previous.result;
    }

    const expectedRecorder =
      confirmedUserId ?? (kind === "completion" ? game.userId : undefined);
    const controller = new AbortController();
    const flight: Flight = {
      kind,
      isWaiting: true,
      stop() {
        if (kind !== "drain") controller.abort();
        previous?.stop();
      },
      result: Promise.resolve({ ok: true }),
    };
    async function resume(): Promise<FlushResult> {
      const activeSender = sender;
      const canCheck = () =>
        activeSender !== undefined &&
        sender === activeSender &&
        currentRecorder !== null &&
        !signOutPause &&
        !isPausedForSignOut();
      const check =
        confirming ??
        (!confirmedUserId && canCheck()
          ? activeSender?.refresh(false)
          : undefined);
      const error = check && (await check);
      flight.isWaiting = false;
      if (error && !confirmedUserId && canCheck() && !drain) {
        if (kind !== "completion") {
          recordSessionFailure(
            gameId,
            error,
            flight.kind === "retry" ? undefined : dueAt,
          );
        }
        return { ok: false, error };
      }
      const userId = confirmedUserId;
      const canSend = () =>
        userId !== undefined &&
        userId === confirmedUserId &&
        !controller.signal.aborted &&
        (drain
          ? userId === drain.userId && drain.isActive()
          : !signOutPause && !isPausedForSignOut());
      if (
        !userId ||
        !canSend() ||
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
      return send({
        gameId,
        userId,
        cache,
        canSend,
        signal: controller.signal,
      });
    }

    inFlight.set(gameId, flight);
    const next = previous ? previous.result.then(resume, resume) : resume();
    flight.result = next.finally(() => {
      if (inFlight.get(gameId) === flight) inFlight.delete(gameId);
      sender?.schedule();
    });
    return flight.result;
  }

  function flush(game: GameScope, dueAt?: number) {
    return sendInOrder(game, "flush", runFlush, undefined, dueAt);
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
      if (currentRecorder === current.userId) {
        applySuccess(
          current,
          setIndex,
          result.value.entries,
          result.value.setCompletionConfirmed ?? true,
        );
      }
      dispatch(pendingWritesActions.flushSucceeded({ keys }));
      return { ok: true };
    });
  }

  async function sendNow(
    game: GameScope,
    setIndex: number,
    entry: PendingEntryContent,
  ): Promise<DirectSendResult> {
    const { gameId } = game;
    const isSameEntry = (item: PendingEntry) => item.entry.id === entry.id;
    const setWrites = () =>
      store
        .getState()
        .pendingWrites.pending.filter(
          (item) => item.gameId === gameId && item.setIndex === setIndex,
        );
    let result = { status: "unreachable" } as DirectSendResult;
    let isSent = false;

    function saved(userId: string | undefined) {
      result = { status: "saved" };
      const keys = setWrites()
        .filter(isSameEntry)
        .map((item) => writeKey(item.entry));
      if (keys.length === 0) return;
      dispatch(pendingWritesActions.flushSucceeded({ keys }));
      dispatch(pendingWritesActions.retryRequested({ gameId, userId }));
    }

    async function sendEntry(current: SendScope): Promise<FlushResult> {
      const flushed = await runFlush(current, {
        setIndex,
        before: entry,
      });
      if (!flushed.ok && directFailure(flushed.error).status !== "refused")
        return flushed;
      const before = setWrites().filter(
        (item) =>
          isSameEntry(item) ||
          (item.isEdit !== true &&
            item.entry.seq < entry.seq &&
            isQueuedBy(item, current.userId)),
      );
      if (before.some((item) => !isSameEntry(item) && isRejectedWrite(item))) {
        result = { status: "blocked" };
        return { ok: true };
      }
      if (
        before.some(
          (item) => !isRejectedWrite(item) || !isQueuedBy(item, current.userId),
        )
      )
        return { ok: true };
      isSent = current.canSend();
      const answer = await transport.send(gameId, setIndex, [entry], current);
      if (!answer) return { ok: true };
      if (!answer.ok) return { ok: false, error: answer.error };
      if (currentRecorder === current.userId) {
        applySuccess(
          current,
          setIndex,
          answer.value.entries,
          answer.value.setCompletionConfirmed,
        );
        saved(current.userId);
      }
      return { ok: true };
    }

    inFlight.get(gameId)?.stop();
    const sending = sendInOrder(game, "completion", sendEntry);
    const flight = inFlight.get(gameId);
    await waitAtMost(
      sending.then((sent) => {
        if (!sent.ok) result = directFailure(sent.error);
      }),
      DIRECT_SEND_LIMIT_MS,
    );
    flight?.stop();

    if (result.status === "refused")
      void game.cache.read(gameId).catch(directFailure);
    if (isSent && result.status === "unreachable") {
      let current;
      try {
        current = await game.cache.read(gameId);
      } catch (error) {
        return directFailure(error);
      }
      const stored = current?.sets[setIndex]?.entries.find(
        ({ id }) => id === entry.id,
      );
      const writtenAt = stored?.editedAt ?? stored?.recordedAt;
      if (writtenAt && Date.parse(writtenAt) === Date.parse(entry.at))
        saved(recorder(game));
    }
    return result;
  }

  function discard({ gameId, cache }: GameScope, entryId: string) {
    dispatch(pendingWritesActions.discarded({ gameId, entryId }));
    cache.revalidate(gameId);
  }

  function beginSignOut(
    cache: CacheWriter,
    fallbackUserId?: string,
  ): PendingSignOut | undefined {
    if (signOutPause || isPausedForSignOut()) return;
    const pause = pauseOtherSenders();
    signOutPause = pause;
    sender?.schedule();
    let expectedUser =
      confirmedUserId ??
      fallbackUserId ??
      currentRecorder ??
      recalledRecorder();
    let drain: { isActive: boolean } | undefined;
    const isActive = () =>
      signOutPause === pause && !isPausedForSignOut(pause.id);

    function countPending() {
      if (!expectedUser) return 0;
      let count = 0;
      for (const sets of groupWrites(writesFor(expectedUser)).values()) {
        for (const entries of sets.values())
          count += writesToSend(entries).length;
      }
      return count;
    }

    async function count() {
      await restorePendingWrites(dispatch, localStoragePendingWrites, true);
      expectedUser = confirmedUserId ?? expectedUser;
      if (
        countPending() === 0 &&
        store.getState().pendingWrites.pending.length > 0 &&
        !confirmedUserId &&
        confirming
      ) {
        await waitAtMost(confirming);
        expectedUser = confirmedUserId ?? expectedUser;
      }
      return countPending();
    }

    async function send() {
      const attempt = { isActive: true };
      drain = attempt;
      const controller = new AbortController();
      await waitAtMost(
        (async () => {
          if (confirming) await confirming;
          else if (!confirmedUserId) await sender?.refresh(false);
          const userId = confirmedUserId;
          if (!userId || !isActive() || !attempt.isActive) return;
          expectedUser = userId;
          await waitForOtherWriteRequests(controller.signal)?.catch(
            () => undefined,
          );
          if (!isActive() || !attempt.isActive) return;
          await restorePendingWrites(dispatch, localStoragePendingWrites, true);
          await Promise.allSettled(
            [...groupWrites(writesFor(userId))].map(([gameId]) =>
              sendInOrder({ gameId, cache }, "drain", runFlush, {
                userId,
                isActive: () => attempt.isActive && isActive(),
              }),
            ),
          );
        })(),
      );
      attempt.isActive = false;
      controller.abort();
      return countPending();
    }

    async function settle() {
      if (drain) drain.isActive = false;
      const controller = new AbortController();
      try {
        await waitAtMost(
          Promise.allSettled([
            ...[...inFlight.values()].map(({ result }) => result),
            waitForOtherWriteRequests(controller.signal),
          ]),
        );
      } finally {
        controller.abort();
      }
    }

    function release() {
      if (drain) drain.isActive = false;
      if (signOutPause !== pause) return;
      signOutPause = undefined;
      pause.release();
      if (currentRecorder !== null) void sender?.refresh(true);
    }
    return { count, send, settle, release };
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
    const active = {
      cache,
      confirm,
      schedule,
      refresh: confirmRecorder,
      retain,
      stop,
    };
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
      if (
        sender !== active ||
        currentRecorder === null ||
        signOutPause ||
        isPausedForSignOut()
      )
        return;
      const now = Date.now();
      const games = new Set<string>();
      for (const item of sessionWrites()) {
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
          void flush({ gameId, cache }, reconnected ? undefined : now);
      }
    }

    function schedule() {
      clearTimeout(timer);
      if (
        sender !== active ||
        currentRecorder === null ||
        signOutPause ||
        isPausedForSignOut()
      )
        return;
      let earliest = Infinity;
      for (const item of sessionWrites()) {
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
      if (confirming && !reconnected) return confirming;
      if (isPausedForSignOut(signOutPause?.id))
        return Promise.resolve(undefined);
      confirmedUserId = undefined;
      schedule();
      const check = confirm()
        .then(
          (userId) => userId ?? SESSION_REQUIRED,
          (error: unknown) =>
            error instanceof ApiClientError &&
            (isRetryableStatus(error.status) ||
              error.status === UNAUTHORIZED_STATUS)
              ? error
              : SESSION_UNREACHABLE,
        )
        .then((result) => {
          if (confirming !== check) return;
          confirming = undefined;
          if (typeof result !== "string") return result;
          const userId = result;
          currentRecorder = confirmedUserId = userId;
          rememberRecorder(userId);
          dispatch(pendingWritesActions.sessionConfirmed({ userId }));
          if (reconnected) flushReady(true);
          schedule();
        });
      confirming = check;
      return check;
    }

    const reconnect = () => confirmRecorder(true);
    const unsubscribe = store.subscribe(schedule);
    const unwatchPause = watchSignOutPause((isPaused) => {
      if (isPaused) {
        confirmedUserId = undefined;
        confirming = undefined;
        schedule();
      } else {
        void confirmRecorder(true);
      }
    });
    void confirmRecorder(false);
    window.addEventListener("online", reconnect);
    function stop() {
      sender = undefined;
      confirming = undefined;
      confirmedUserId = undefined;
      unsubscribe();
      unwatchPause();
      clearTimeout(timer);
      window.removeEventListener("online", reconnect);
    }

    return retain();
  }

  return {
    startGame,
    startSender,
    beginSignOut,
    enqueue,
    flush,
    retry,
    retrySetCompletion,
    sendNow,
    discard,
    forgetRecorder,
  };
}
