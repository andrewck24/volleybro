import { EntryType } from "@/entities/game";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import { deriveSyncStatus, writeKey } from "@/lib/features/game/pending-writes";
import {
  createPendingWriteQueue,
  type CacheWriter,
  type SendAttempt,
} from "@/lib/features/game/pending-writes/queue";
import type {
  EntryView,
  EntryWriteResponse,
  GameView,
} from "@/lib/features/game/types";
import type { RetryOutcome } from "@/shared/retry";
import { makeStore } from "@/lib/redux/store";
import { lastRally } from "@test/support/fixtures/finished-set";
import { ApiClientError } from "@/lib/api/api-client";
import { deferred } from "@test/support/gates";

const rally = (id: string) => ({
  ...lastRally,
  type: EntryType.RALLY as const,
  id,
  at: "2026-10-27T01:02:03.000Z",
});
const cache: CacheWriter = {
  apply() {},
  revalidate() {},
  read: async () => undefined,
};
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
  const attempts: SendAttempt[] = [];
  const queue = createPendingWriteQueue({
    store,
    transport: {
      async send(gameId, setIndex, entries, attempt) {
        attempts.push(attempt);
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
  return { store, queue, sent, answers, attempts, open };
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(async () => {
  for (const stop of stopSenders.splice(0)) stop();
  await Promise.resolve();
  vi.useRealTimers();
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
    await vi.advanceTimersByTimeAsync(0);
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
      await vi.advanceTimersByTimeAsync(0);
      expect(sent.map((r) => r.ids)).toEqual([["first"]]);
      first.release();
      await active;
      await vi.advanceTimersByTimeAsync(0);
      const waiting = early ?? queue.flush(game);
      await vi.advanceTimersByTimeAsync(0);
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
    await vi.advanceTimersByTimeAsync(2000 - 1);
    expect(sent).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(sent.map((r) => r.ids)).toEqual([["later", "earlier"]]);
  } finally {
    stop();
  }
  await vi.runAllTimersAsync();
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
  await vi.advanceTimersByTimeAsync(0);
  stop();
  expect(sent).toHaveLength(2);
  window.dispatchEvent(new Event("online"));
  await vi.advanceTimersByTimeAsync(0);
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
  await vi.advanceTimersByTimeAsync(0);
  const waiting = queue.flush(old);
  stop();
  const leave = await open(current);
  try {
    await vi.advanceTimersByTimeAsync(0);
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
  const remove = vi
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
    if (source === "scheduled") await vi.advanceTimersByTimeAsync(0);
    stop();
    gate.release();
    await active;
    if (waiting) expect(await waiting).toEqual({ ok: false, error: "offline" });
    await vi.advanceTimersByTimeAsync(0);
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
  await vi.advanceTimersByTimeAsync(9999);
  expect(sent.map(({ ids }) => ids)).toEqual([["in-flight"]]);
  await vi.advanceTimersByTimeAsync(1);
  expect(await sending).toBe(2);

  let settled = false;
  const settling = signOut.settle().then(() => {
    settled = true;
  });
  await vi.advanceTimersByTimeAsync(9999);
  expect(settled).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  await settling;
  queue.forgetRecorder();
  signOut.release();
  reply.release();
  await vi.advanceTimersByTimeAsync(0);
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
  await vi.advanceTimersByTimeAsync(0);
  expect(sent).toEqual([]);
  await vi.advanceTimersByTimeAsync(2000);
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
  await vi.advanceTimersByTimeAsync(0);
  await vi.advanceTimersByTimeAsync(2000);
  expect(deriveSyncStatus(store.getState().pendingWrites, game.gameId)).toBe(
    "unsent",
  );
  await vi.advanceTimersByTimeAsync(3_600_000);
  expect(checks).toBe(5);
  expect(sent).toEqual([]);
});

it("reports an absent session like a 401 and sends only after sign-in", async () => {
  let isSignedIn = false;
  const { queue, sent, store, open } = await setup(async () =>
    isSignedIn ? "recorder" : undefined,
  );
  queue.enqueue({ ...game, userId: "recorder" }, 0, rally("waiting"), false);
  await vi.advanceTimersByTimeAsync(0);
  expect(deriveSyncStatus(store.getState().pendingWrites, game.gameId)).toBe(
    "failed",
  );
  expect(store.getState().pendingWrites.pending[0]?.lastError?.status).toBe(
    401,
  );
  expect(sent).toEqual([]);
  isSignedIn = true;
  await open({ ...game, cache: { ...cache } });
  await vi.advanceTimersByTimeAsync(0);
  expect(sent.map(({ ids }) => ids)).toEqual([["waiting"]]);
});

describe("an edit that changes a result, sent without the queue", () => {
  const editedAt = "2026-10-27T02:00:00.000Z";
  const edit = { ...rally("last"), seq: 9, at: editedAt };
  const earlier = (id: string, seq = 3) => ({ ...rally(id), seq });
  const failedWith = (status: number, reason = "NETWORK_ERROR") => ({
    ok: false as const,
    retryable: status >= 500,
    error: new ApiClientError(reason, { code: "TRANSIENT", reason, status }),
  });
  const pendingOf = (store: ReturnType<typeof makeStore>) =>
    store
      .getState()
      .pendingWrites.pending.map(({ entry, attempts, lastError }) => ({
        id: entry.id,
        attempts,
        status: lastError?.status,
      }));
  const storing = (stored: Partial<EntryView>): CacheWriter => ({
    ...cache,
    read: async () =>
      ({
        sets: [{ entries: [{ ...edit, ...stored }] }],
      }) as unknown as GameView,
  });

  it("applies the answer like the queue does, and leaves nothing to send later", async () => {
    const { store, queue, sent, answers, attempts, open } = await setup();
    const apply = vi.fn();
    await open({ ...game, cache: { ...cache, apply } });
    answers.push(
      Promise.resolve({
        ok: true,
        value: { entries: [edit], setCompletionConfirmed: false },
      }),
    );

    const result = await queue.sendNow(game, 0, edit);

    expect(result).toEqual({ status: "saved" });
    expect(apply).toHaveBeenCalledWith("g", 0, [edit]);
    expect(store.getState().setCompletion).toEqual({ "g:0": false });
    expect(attempts[0]!.userId).toBe("recorder");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent.map(({ ids }) => ids)).toEqual([["last"]]);
  });

  it("does not wait for a write of another set that gets no answer", async () => {
    const { store, queue, sent, answers } = await setup();
    const gate = deferred();
    answers.push(gate.promise.then(() => failedWith(503)));
    queue.enqueue(game, 1, earlier("other-set"), false);
    void queue.flush(game);
    await vi.advanceTimersByTimeAsync(0);

    const sending = queue.sendNow(game, 0, edit);
    gate.release();

    expect(await sending).toEqual({ status: "saved" });
    expect(pendingOf(store)).toEqual([
      { id: "other-set", attempts: 0, status: undefined },
    ]);
    expect(sent.map(({ ids }) => ids)).toEqual([["other-set"], ["last"]]);
  });

  it.each([
    ["an earlier rally", earlier("before")],
    [
      "an older edit of the same rally",
      { ...edit, at: "2026-10-27T01:00:00.000Z" },
    ],
  ])(
    "tries %s whose attempts have ended once more, and stops when it fails",
    async (_name, waiting) => {
      const { store, queue, sent, answers } = await setup();
      queue.enqueue(game, 0, waiting, true);
      store.dispatch(pendingWritesActions.held({ keys: [writeKey(waiting)] }));
      answers.push(Promise.resolve(failedWith(503)));

      expect(await queue.sendNow(game, 0, edit)).toEqual({
        status: "unreachable",
      });
      expect(sent.map(({ times }) => times)).toEqual([[waiting.at]]);
      expect(pendingOf(store)).toEqual([
        { id: waiting.id, attempts: 1, status: 503 },
      ]);

      expect(await queue.sendNow(game, 0, edit)).toEqual({ status: "saved" });
      expect(sent.map(({ times }) => times)).toEqual([
        [waiting.at],
        [waiting.at],
        [editedAt],
      ]);
      expect(pendingOf(store)).toEqual([]);
    },
  );

  it("gives up after fifteen seconds and sends the queued write it stopped again", async () => {
    const { store, queue, sent, answers, attempts } = await setup();
    const gate = deferred();
    answers.push(gate.promise.then(() => failedWith(503)));
    queue.enqueue(game, 0, earlier("before"), false);
    let result: unknown;
    void queue.sendNow(game, 0, edit).then((settled) => {
      result = settled;
    });

    await vi.advanceTimersByTimeAsync(14_999);
    expect(result).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(result).toEqual({ status: "unreachable" });
    expect(attempts[0]!.signal.aborted).toBe(true);
    expect(attempts[0]!.canSend()).toBe(false);
    expect(pendingOf(store)).toEqual([
      { id: "before", attempts: 0, status: undefined },
    ]);

    gate.release();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent.map(({ ids }) => ids)).toEqual([["before"], ["before"]]);
    expect(pendingOf(store)).toEqual([]);
  });

  it("is not sent after an earlier rally of the set that the server refused", async () => {
    const { store, queue, sent, answers } = await setup();
    queue.enqueue(game, 0, earlier("before"), false);
    answers.push(Promise.resolve(failedWith(400, "RALLY_NOT_ALLOWED")));

    expect(await queue.sendNow(game, 0, edit)).toEqual({ status: "blocked" });
    expect(sent.map(({ ids }) => ids)).toEqual([["before"]]);
    expect(pendingOf(store)).toEqual([
      { id: "before", attempts: 1, status: 400 },
    ]);
  });

  const refuse = (
    { dispatch }: ReturnType<typeof makeStore>,
    entry: Parameters<typeof writeKey>[0],
  ) =>
    dispatch(
      pendingWritesActions.flushFailed({
        keys: [writeKey(entry)],
        retryable: false,
        lastError: { code: "VALIDATION", reason: "X", status: 400 },
      }),
    );
  const unsentEdited = { ...edit, at: "2026-10-27T01:00:00.000Z" };

  it("names the refused earlier rally while the edited rally itself waits behind it", async () => {
    const { store, queue, sent } = await setup();
    const refused = earlier("before");
    queue.enqueue(game, 0, refused, false);
    queue.enqueue(game, 0, unsentEdited, false);
    refuse(store, refused);

    expect(await queue.sendNow(game, 0, edit)).toEqual({ status: "blocked" });
    expect(sent).toEqual([]);
    expect(pendingOf(store).map(({ id }) => id)).toEqual(["before", "last"]);
  });

  it.each([
    ["an unsent earlier rally of another recorder", "someone", false, false],
    ["a refused earlier edit", "recorder", true, true],
  ])("is not held back by %s", async (_name, userId, isEdit, isRefused) => {
    const { store, queue, sent } = await setup();
    const other = earlier("before");
    store.dispatch(
      pendingWritesActions.enqueued({
        gameId: "g",
        setIndex: 0,
        entry: other,
        userId,
        isEdit,
      }),
    );
    if (isRefused) refuse(store, other);

    expect(await queue.sendNow(game, 0, edit)).toEqual({ status: "saved" });
    expect(sent.map(({ ids }) => ids)).toEqual([["last"]]);
    expect(pendingOf(store).map(({ id }) => id)).toEqual(["before"]);
  });

  it("leaves another recorder's refused write of the same rally alone", async () => {
    const { store, queue, sent } = await setup();
    store.dispatch(
      pendingWritesActions.enqueued({
        gameId: "g",
        setIndex: 0,
        entry: unsentEdited,
        userId: "someone",
        isEdit: true,
      }),
    );
    refuse(store, unsentEdited);

    expect(await queue.sendNow(game, 0, edit)).toEqual({
      status: "unreachable",
    });
    expect(sent).toEqual([]);
    expect(pendingOf(store)).toHaveLength(1);
  });

  it("is not sent when the session turns out to belong to another recorder than the page", async () => {
    const gate = deferred();
    const { queue, sent } = await setup(async () => {
      await gate.promise;
      return "someone";
    });
    const sending = queue.sendNow({ ...game, userId: "recorder" }, 0, edit);
    gate.release();

    expect(await sending).toEqual({ status: "unreachable" });
    expect(sent).toEqual([]);
  });

  it("clears the refused write of the same rally when only the answer was lost", async () => {
    const { store, queue, sent, answers } = await setup();
    queue.enqueue(game, 0, unsentEdited, false);
    queue.enqueue(game, 0, earlier("after", 10), false);
    refuse(store, unsentEdited);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent).toEqual([]);
    answers.push(Promise.resolve(failedWith(503)));

    expect(
      await queue.sendNow({ ...game, cache: storing({ editedAt }) }, 0, edit),
    ).toEqual({ status: "saved" });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent.map(({ ids }) => ids)).toEqual([["last"], ["after"]]);
    expect(pendingOf(store)).toEqual([]);
  });

  it("sends a corrected earlier rally before the edit of a rally that was refused too", async () => {
    const { store, queue, sent } = await setup();
    queue.enqueue(game, 0, earlier("corrected"), false);
    queue.enqueue(game, 0, unsentEdited, false);
    queue.enqueue(game, 0, earlier("after", 10), false);
    refuse(store, unsentEdited);

    expect(await queue.sendNow(game, 0, edit)).toEqual({ status: "saved" });
    await vi.advanceTimersByTimeAsync(0);
    expect(sent.map(({ ids }) => ids)).toEqual([
      ["corrected"],
      ["last"],
      ["after"],
    ]);
    expect(pendingOf(store)).toEqual([]);
  });

  it("replaces a refused write of the same rally only once it is saved", async () => {
    const { store, queue, sent, answers } = await setup();
    queue.enqueue(game, 0, unsentEdited, false);
    queue.enqueue(game, 0, { ...earlier("after", 10) }, false);
    refuse(store, unsentEdited);
    answers.push(Promise.resolve(failedWith(503)));

    expect(await queue.sendNow(game, 0, edit)).toEqual({
      status: "unreachable",
    });
    expect(pendingOf(store).map(({ id }) => id)).toEqual(["last", "after"]);

    expect(await queue.sendNow(game, 0, edit)).toEqual({ status: "saved" });
    await vi.advanceTimersByTimeAsync(0);
    expect(sent.map(({ ids }) => ids)).toEqual([["last"], ["last"], ["after"]]);
    expect(pendingOf(store)).toEqual([]);
  });

  it.each([
    [
      "saved, when the match read afterwards holds this edit",
      { editedAt },
      "saved",
    ],
    [
      "saved, when it holds this edit as the first write of the rally",
      { recordedAt: editedAt },
      "saved",
    ],
    [
      "not saved, when it holds an older edit",
      { recordedAt: editedAt, editedAt: "2026-10-27T01:30:00.000Z" },
      "unreachable",
    ],
  ])("counts a lost answer as %s", async (_name, stored, status) => {
    const { queue, sent, answers } = await setup();
    answers.push(Promise.resolve(failedWith(503)));

    const result = await queue.sendNow(
      { ...game, cache: storing(stored) },
      0,
      edit,
    );

    expect(result).toEqual({ status });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent).toHaveLength(1);
  });

  it.each([
    [
      "a refusal with its reason",
      failedWith(400, "ENTRY_WINNER_CHANGED"),
      { status: "refused", reason: "ENTRY_WINNER_CHANGED" },
    ],
    [
      "an ended session",
      failedWith(401, "SESSION_REQUIRED"),
      { status: "signed-out" },
    ],
  ])("reports %s and keeps nothing", async (_name, answer, expected) => {
    const { store, queue, answers } = await setup();
    answers.push(Promise.resolve(answer));

    expect(await queue.sendNow(game, 0, edit)).toEqual(expected);
    expect(pendingOf(store)).toEqual([]);
  });

  it("reads the match again after a refusal", async () => {
    const { queue, answers } = await setup();
    const read = vi.fn(async () => undefined);
    answers.push(Promise.resolve(failedWith(400, "ENTRY_WINNER_CHANGED")));

    await queue.sendNow({ ...game, cache: { ...cache, read } }, 0, edit);

    expect(read).toHaveBeenCalledWith("g");
  });

  it("stops for good when the recorder signs out during the send", async () => {
    const { store, queue, sent, answers, attempts, open } = await setup();
    const apply = vi.fn();
    await open({ ...game, cache: { ...cache, apply } });
    const gate = deferred();
    answers.push(gate.promise.then(() => success));
    const sending = queue.sendNow({ ...game, userId: "recorder" }, 0, edit);
    await vi.advanceTimersByTimeAsync(0);

    queue.forgetRecorder();
    expect(attempts[0]!.canSend()).toBe(false);
    gate.release();

    expect(await sending).toEqual({ status: "unreachable" });
    expect(apply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent).toHaveLength(1);
    expect(pendingOf(store)).toEqual([]);
  });
});
