import { EntryType } from "@/entities/game";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import {
  deriveSyncStatus,
  writeKey,
  PENDING_WRITE_BACKGROUND_RETRY_DELAYS_MS,
} from "@/lib/features/game/pending-writes";
import {
  createPendingWriteQueue,
  type CacheWriter,
} from "@/lib/features/game/pending-writes/queue";
import type { EntryView, EntryWriteResponse } from "@/lib/features/game/types";
import type { RetryOutcome } from "@/lib/retry";
import { makeStore } from "@/lib/redux/store";
import { lastRally } from "@test/support/fixtures/finished-set";
import { deferred } from "@test/support/gates";

const rally = (id: string) => ({
  ...lastRally,
  type: EntryType.RALLY as const,
  id,
  at: "2026-10-27T01:02:03.000Z",
});
const cache: CacheWriter = { apply() {}, revalidate() {} };
const game = { gameId: "g", cache };
const success: RetryOutcome<EntryWriteResponse> = {
  ok: true,
  value: { entries: [] },
};
const failure = (error: string) =>
  ({ ok: false, error, retryable: true }) as const;

const stopSenders: (() => void)[] = [];

async function setup(confirmRecorder?: () => Promise<string | undefined>) {
  const store = makeStore();
  const sent: {
    gameId: string;
    setIndex: number;
    ids: string[];
    times: string[];
  }[] = [];
  const answers: Promise<RetryOutcome<EntryWriteResponse>>[] = [];
  const queue = createPendingWriteQueue({
    store,
    transport: {
      async send(gameId, setIndex, entries) {
        sent.push({
          gameId,
          setIndex,
          ids: entries.map((e) => e.id),
          times: entries.map((e) => e.at),
        });
        return answers.shift() ?? success;
      },
    },
  });
  let userId = "recorder";
  const open = async (scope = game as typeof game & { userId?: string }) => {
    userId = scope.userId ?? userId;
    const start = queue.startSender(
      scope.cache,
      confirmRecorder ?? (async () => userId),
    );
    stopSenders.push(start);
    await Promise.resolve();
    await Promise.resolve();
    return start;
  };
  await open();
  return { store, queue, sent, answers, open };
}

beforeEach(() => {
  localStorage.clear();
  jest.useFakeTimers({ doNotFake: ["nextTick"] });
});
afterEach(async () => {
  for (const stop of stopSenders.splice(0)) stop();
  await Promise.resolve();
  jest.useRealTimers();
});

it("groups sets in first-seen order and returns the first error while applying each outcome", async () => {
  const { store, queue, sent, answers } = await setup();
  queue.enqueue(game, 1, rally("a"), false);
  queue.enqueue(game, 0, rally("b"), false);
  queue.enqueue(game, 1, rally("c"), false);
  queue.enqueue(game, 2, rally("d"), false);
  answers.push(
    Promise.resolve(failure("first")),
    Promise.resolve(failure("second")),
    Promise.resolve({
      ok: true,
      value: { entries: [], setCompletionConfirmed: false },
    }),
  );

  expect(await queue.flush(game)).toEqual({ ok: false, error: "first" });
  expect(sent.map(({ setIndex, ids }) => [setIndex, ids])).toEqual([
    [1, ["a", "c"]],
    [0, ["b"]],
    [2, ["d"]],
  ]);
  expect(store.getState().pendingWrites.pending).toMatchObject([
    { entry: { id: "a" }, attempts: 1 },
    { entry: { id: "b" }, attempts: 1 },
    { entry: { id: "c" }, attempts: 1 },
  ]);
  expect(store.getState().setCompletion).toEqual({ "g:2": false });
});

it("shares a send across restart and sign-in while another game flushes independently", async () => {
  const { queue, sent, answers, open } = await setup();
  const gate = deferred();
  answers.push(gate.promise.then(() => failure("offline")));
  const stop = await open(game);
  queue.enqueue(game, 0, rally("first"), false);
  const first = queue.flush(game);
  stop();
  const signedIn = { ...game, userId: "recorder" };
  const leave = await open(signedIn);
  try {
    const joined = queue.retry(signedIn);
    await jest.advanceTimersByTimeAsync(0);
    const other = { ...game, gameId: "other" };
    queue.enqueue(other, 0, rally("second"), false);
    await queue.flush(other);
    expect(sent.map((request) => request.gameId)).toEqual(["g", "other"]);
    gate.release();
    expect(await joined).toEqual({ ok: false, error: "offline" });
    await first;
  } finally {
    leave();
  }
});

it.each(["flush", "retry"] as const)(
  "waits for the active send, retries only the original rally, then runs a waiting %s",
  async (command) => {
    const { store, queue, sent, answers, open } = await setup();
    const stop = await open(game);
    try {
      const first = deferred();
      const completion = deferred();
      answers.push(
        first.promise.then(() => success),
        completion.promise.then(() => success),
        Promise.resolve(failure("later")),
      );
      queue.enqueue(game, 0, rally("first"), false);
      const active = queue.flush(game);
      const recordedAt = "2026-10-27T00:00:00.000Z";
      const retry = queue.retrySetCompletion(game, 1, {
        ...rally("last"),
        recordedAt,
      });
      queue.enqueue(game, 2, rally("later"), false);
      const early = command === "retry" ? queue.retry(game) : undefined;
      await jest.advanceTimersByTimeAsync(0);
      expect(sent.map((r) => r.ids)).toEqual([["first"]]);
      first.release();
      await active;
      await jest.advanceTimersByTimeAsync(0);
      const waiting = early ?? queue.flush(game);
      await jest.advanceTimersByTimeAsync(0);
      expect(sent).toHaveLength(2);
      expect(sent[1]).toEqual({
        gameId: "g",
        setIndex: 1,
        ids: ["last"],
        times: [recordedAt],
      });
      expect(store.getState().setCompletion).toEqual({});
      completion.release();
      expect(await retry).toEqual({ ok: true });
      expect(await waiting).toEqual({ ok: false, error: "later" });
      expect(sent.map((r) => r.ids)).toEqual([["first"], ["last"], ["later"]]);
      expect(store.getState().setCompletion).toEqual({ "g:1": true });
    } finally {
      stop();
    }
  },
);

it("returns a failed completion without notifying store subscribers or storing the rally", async () => {
  const { store, queue, answers } = await setup();
  answers.push(Promise.resolve(failure("offline")));
  const before = store.getState();
  const changes: unknown[] = [];
  const stop = store.subscribe(() => changes.push(store.getState()));
  expect(await queue.retrySetCompletion(game, 0, rally("last"))).toEqual({
    ok: false,
    error: "offline",
  });
  stop();
  expect(changes).toEqual([]);
  expect(store.getState()).toEqual(before);
});

it("holds later writes behind a rejected creation but retries the last rally with its optimistic time", async () => {
  const { store, queue, sent, answers } = await setup();
  queue.enqueue(game, 0, rally("rejected"), false);
  store.dispatch(
    pendingWritesActions.flushFailed({
      keys: [writeKey(rally("rejected"))],
      retryable: false,
      lastError: { status: 400, code: "VALIDATION", reason: "INVALID_INPUT" },
    }),
  );
  const last = rally("last");
  queue.enqueue(game, 0, last, false);
  await queue.flush(game);
  expect(store.getState().pendingWrites.pending[1]?.nextAttemptAt).toBeNull();
  answers.push(
    Promise.resolve({
      ok: true,
      value: { entries: [], setCompletionConfirmed: false },
    }),
  );
  await queue.retrySetCompletion(game, 0, last);
  expect(sent).toEqual([
    { gameId: "g", setIndex: 0, ids: ["last"], times: [last.at] },
  ]);
  expect(store.getState().pendingWrites.pending.map((p) => p.entry.id)).toEqual(
    ["rejected"],
  );
  expect(store.getState().setCompletion).toEqual({ "g:0": false });
});

it("retries at the earliest deadline and cancels the next attempt on stop", async () => {
  const { queue, store, sent, answers, open } = await setup();
  const stop = await open(game);
  try {
    queue.enqueue(game, 0, rally("later"), false);
    queue.enqueue(game, 0, rally("earlier"), false);
    for (const id of ["later", "later", "earlier"]) {
      store.dispatch(
        pendingWritesActions.flushFailed({
          keys: [writeKey(rally(id))],
          retryable: true,
        }),
      );
    }
    answers.push(Promise.resolve(failure("offline")));
    await jest.advanceTimersByTimeAsync(
      PENDING_WRITE_BACKGROUND_RETRY_DELAYS_MS[0]! - 1,
    );
    expect(sent).toHaveLength(0);
    await jest.advanceTimersByTimeAsync(1);
    expect(sent.map((r) => r.ids)).toEqual([["later", "earlier"]]);
  } finally {
    stop();
  }
  await jest.runAllTimersAsync();
  expect(sent).toHaveLength(1);
});

it("flushes on reconnect only while the game is started", async () => {
  const { queue, sent, answers, open } = await setup();
  queue.enqueue(game, 0, rally("offline"), false);
  answers.push(
    Promise.resolve(failure("offline")),
    Promise.resolve(failure("offline")),
  );
  await queue.flush(game);
  const stop = await open(game);
  window.dispatchEvent(new Event("online"));
  await jest.advanceTimersByTimeAsync(0);
  stop();
  expect(sent).toHaveLength(2);
  window.dispatchEvent(new Event("online"));
  await jest.advanceTimersByTimeAsync(0);
  expect(sent).toHaveLength(2);
});

it("runs a waiting flush for the replacement recorder and shares its actual result", async () => {
  const { queue, store, sent, answers, open } = await setup();
  const old = { ...game, userId: "old" };
  const current = { ...game, userId: "new" };
  const stop = await open(old);
  const gate = deferred();
  answers.push(
    gate.promise.then(() => success),
    Promise.resolve(failure("busy")),
  );
  const completion = queue.retrySetCompletion(old, 1, rally("last"));
  queue.enqueue(old, 0, rally("old"), false);
  store.dispatch(
    pendingWritesActions.enqueued({
      gameId: game.gameId,
      setIndex: 0,
      userId: current.userId,
      entry: rally("new"),
    }),
  );
  await jest.advanceTimersByTimeAsync(0);
  const waiting = queue.flush(old);
  stop();
  const leave = await open(current);
  try {
    await jest.advanceTimersByTimeAsync(0);
    const joined = queue.retry(current);
    gate.release();
    await completion;
    expect(await waiting).toEqual({ ok: false, error: "busy" });
    expect(await joined).toEqual({ ok: false, error: "busy" });
    expect(sent.map((r) => r.ids)).toEqual([["last"], ["new"]]);
    expect(store.getState().pendingWrites.pending).toMatchObject([
      { userId: "old", attempts: 0 },
      { userId: "new", attempts: 1 },
    ]);
  } finally {
    leave();
  }
});

it("leaves a waiting retry untouched on sign-out even when storage still names the recorder", async () => {
  const { queue, store, sent, answers, open } = await setup();
  const scope = { ...game, userId: "first" };
  const stop = await open(scope);
  const gate = deferred();
  answers.push(gate.promise.then(() => failure("offline")));
  const completion = queue.retrySetCompletion(scope, 1, rally("last"));
  queue.enqueue(scope, 0, rally("pending"), false);
  store.dispatch(
    pendingWritesActions.held({ keys: [writeKey(rally("pending"))] }),
  );
  const before = store.getState();
  const waiting = queue.retry(scope);
  const remove = jest
    .spyOn(Storage.prototype, "removeItem")
    .mockImplementation(() => {
      throw new Error("unavailable");
    });
  try {
    queue.forgetRecorder();
  } finally {
    remove.mockRestore();
  }
  stop();
  gate.release();
  await completion;
  expect(await waiting).toEqual({ ok: true });
  expect(sent.map((r) => r.ids)).toEqual([["last"]]);
  expect(store.getState()).toEqual(before);
});

it.each(["the recorder signs out", "the recorder changes"])(
  "leaves a waiting completion unconfirmed when %s",
  async (change) => {
    const { queue, store, sent, answers, open } = await setup();
    const old = { ...game, userId: "old" };
    const stop = await open(old);
    const gate = deferred();
    answers.push(gate.promise.then(() => success));
    queue.enqueue(old, 0, rally("first"), false);
    const first = queue.flush(old);
    const waiting = queue.retrySetCompletion(game, 1, rally("last"));
    stop();
    if (change === "the recorder signs out") queue.forgetRecorder();
    const leave =
      change === "the recorder changes"
        ? await open({ ...game, userId: "new" })
        : undefined;
    try {
      gate.release();
      await first;
      expect(await waiting).toEqual({ ok: false, error: expect.any(Error) });
      expect(sent.map((r) => r.ids)).toEqual([["first"]]);
      expect(store.getState().setCompletion).toEqual({});
    } finally {
      leave?.();
    }
  },
);

it("uses the current cache for the same recorder even after the previous send throws", async () => {
  const { queue, store, sent, answers, open } = await setup();
  const old = { ...game, userId: "same" };
  const stop = await open(old);
  const gate = deferred();
  answers.push(
    gate.promise.then(() => {
      throw new Error("disconnected");
    }),
    Promise.resolve({ ok: true, value: { entries: [rally("last")] } }),
  );
  queue.enqueue(old, 0, rally("first"), false);
  const first = queue.flush(old);
  const waiting = queue.retrySetCompletion(game, 1, rally("last"));
  const cached = new Map<number, EntryView[]>();
  const leave = await open({
    ...game,
    cache: {
      ...cache,
      apply: (_, index, entries) => cached.set(index, entries),
    },
  });
  stop();
  try {
    gate.release();
    await expect(first).rejects.toThrow("disconnected");
    expect(await waiting).toEqual({ ok: true });
    expect(cached.get(1)).toMatchObject([{ id: "last" }]);
    expect(sent.map((r) => r.ids)).toEqual([["first"], ["last"]]);
    expect(store.getState().setCompletion).toEqual({ "g:1": true });
  } finally {
    leave();
  }
});

it.each(["scheduled", "manual"])(
  "finishes a waiting %s flush after exit without sending again",
  async (source) => {
    const { queue, store, sent, answers } = await setup();
    const scope = { ...game, userId: "recorder" };
    const stop = queue.startGame(scope);
    const gate = deferred();
    answers.push(
      gate.promise.then(() => success),
      Promise.resolve(failure("offline")),
    );
    const active = queue.retrySetCompletion(scope, 1, rally("last"));
    queue.enqueue(scope, 0, rally("waiting"), false);
    const waiting = source === "manual" ? queue.flush(scope) : undefined;
    if (source === "scheduled") await jest.advanceTimersByTimeAsync(0);
    stop();
    gate.release();
    await active;
    if (waiting) expect(await waiting).toEqual({ ok: false, error: "offline" });
    await jest.advanceTimersByTimeAsync(0);
    expect(sent.map((r) => r.ids)).toEqual([["last"], ["waiting"]]);
    expect(store.getState().pendingWrites.pending).toMatchObject([
      { userId: "recorder", attempts: 1 },
    ]);
  },
);

it("resends the waiting completion after exit under the original recorder", async () => {
  const { queue, store, sent, answers } = await setup();
  const scope = { ...game, userId: "recorder" };
  const stop = queue.startGame(scope);
  const gate = deferred();
  answers.push(gate.promise.then(() => success));
  queue.enqueue(scope, 0, rally("first"), false);
  const first = queue.flush(scope);
  const waiting = queue.retrySetCompletion(game, 1, rally("last"));
  stop();
  gate.release();
  await first;
  expect(await waiting).toEqual({ ok: true });
  expect(sent.map((r) => r.ids)).toEqual([["first"], ["last"]]);
  expect(store.getState().setCompletion).toEqual({ "g:1": true });
});

it("keeps the recorder in memory until the same session arrives during a send", async () => {
  const { queue, store, sent, answers, open } = await setup();
  const signedIn = { ...game, userId: "recorder" };
  (await open(signedIn))();
  localStorage.clear();
  const stop = await open(game);
  const gate = deferred();
  answers.push(gate.promise.then(() => success));
  queue.enqueue(game, 0, rally("first"), false);
  expect(store.getState().pendingWrites.pending[0]?.userId).toBe("recorder");
  const first = queue.flush(game);
  const waiting = queue.retrySetCompletion(game, 1, rally("last"));
  stop();
  const leave = await open(signedIn);
  try {
    gate.release();
    await first;
    expect(await waiting).toEqual({ ok: true });
    expect(sent.map((r) => r.ids)).toEqual([["first"], ["last"]]);
  } finally {
    leave();
  }
});

it("stops at ten seconds and waits at most ten more without failing the writes it stopped", async () => {
  const { queue, store, sent, answers } = await setup();
  queue.enqueue(game, 0, rally("in-flight"), false);
  queue.enqueue(game, 1, rally("still-queued"), false);
  const reply = deferred();
  answers.push(reply.promise.then(() => failure("offline")));

  const signOut = queue.beginSignOut(cache)!;
  expect(await signOut.count()).toBe(2);
  const sending = signOut.send();
  await jest.advanceTimersByTimeAsync(9999);
  expect(sent.map(({ ids }) => ids)).toEqual([["in-flight"]]);
  await jest.advanceTimersByTimeAsync(1);
  expect(await sending).toBe(2);

  let settled = false;
  const settling = signOut.settle().then(() => {
    settled = true;
  });
  await jest.advanceTimersByTimeAsync(9999);
  expect(settled).toBe(false);
  await jest.advanceTimersByTimeAsync(1);
  await settling;
  queue.forgetRecorder();
  signOut.release();
  reply.release();
  await jest.advanceTimersByTimeAsync(0);
  expect(sent.map(({ ids }) => ids)).toEqual([["in-flight"]]);
  expect(
    store.getState().pendingWrites.pending.map(({ attempts, lastError }) => ({
      attempts,
      lastError,
    })),
  ).toEqual([
    { attempts: 0, lastError: undefined },
    { attempts: 0, lastError: undefined },
  ]);
});

it("recovers on the existing schedule and shares one session check across due matches", async () => {
  let checks = 0;
  const { queue, sent } = await setup(async () => {
    if (++checks <= 2) throw new Error("unreachable");
    return "recorder";
  });
  queue.enqueue(game, 0, rally("first"), false);
  queue.enqueue({ ...game, gameId: "other" }, 1, rally("second"), false);
  await jest.advanceTimersByTimeAsync(0);
  expect(sent).toEqual([]);
  await jest.advanceTimersByTimeAsync(
    PENDING_WRITE_BACKGROUND_RETRY_DELAYS_MS[0]!,
  );
  expect(sent.map(({ gameId, ids }) => [gameId, ids])).toEqual([
    ["g", ["first"]],
    ["other", ["second"]],
  ]);
  expect(checks).toBe(3);
});

it("checks the session again when a recorder retries by hand", async () => {
  let connected = false;
  const { queue, sent } = await setup(async () => {
    if (!connected) throw new Error("unreachable");
    return "recorder";
  });
  queue.enqueue(game, 0, rally("unsent"), false);
  expect(await queue.flush(game)).toMatchObject({ ok: false });
  connected = true;
  expect(await queue.retry(game)).toEqual({ ok: true });
  expect(sent.map(({ ids }) => ids)).toEqual([["unsent"]]);
});

it("shows unsent after failed session checks and exhausts the existing schedule", async () => {
  let checks = 0;
  const { queue, sent, store } = await setup(async () => {
    checks++;
    throw new Error("unreachable");
  });
  queue.enqueue(game, 0, rally("unsent"), false);
  await jest.advanceTimersByTimeAsync(0);
  await jest.advanceTimersByTimeAsync(
    PENDING_WRITE_BACKGROUND_RETRY_DELAYS_MS[0]!,
  );
  expect(deriveSyncStatus(store.getState().pendingWrites, game.gameId)).toBe(
    "unsent",
  );
  await jest.advanceTimersByTimeAsync(3_600_000);
  expect(checks).toBe(2 + PENDING_WRITE_BACKGROUND_RETRY_DELAYS_MS.length);
  expect(sent).toEqual([]);
});

it("reports an absent session like a 401 and sends only after sign-in", async () => {
  let isSignedIn = false;
  const { queue, sent, store, open } = await setup(async () =>
    isSignedIn ? "recorder" : undefined,
  );
  queue.enqueue({ ...game, userId: "recorder" }, 0, rally("waiting"), false);
  await jest.advanceTimersByTimeAsync(0);
  expect(deriveSyncStatus(store.getState().pendingWrites, game.gameId)).toBe(
    "failed",
  );
  expect(store.getState().pendingWrites.pending[0]?.lastError?.status).toBe(
    401,
  );
  expect(sent).toEqual([]);
  isSignedIn = true;
  await open({ ...game, cache: { ...cache } });
  await jest.advanceTimersByTimeAsync(0);
  expect(sent.map(({ ids }) => ids)).toEqual([["waiting"]]);
});
