import { PendingWriteSender } from "@/components/layout/pending-write-sender";
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { Provider } from "react-redux";
import { useGame, useUser } from "@/hooks/use-data";
import {
  PendingWritesContext,
  usePendingWrites,
  usePendingWritesContext,
} from "@/hooks/use-pending-writes";
import { EntryType } from "@/entities/game";
import { currentLineups } from "@test/support/fixtures/lineup-writes";
import { PENDING_WRITE_IMMEDIATE_RETRY_DELAYS_MS } from "@/lib/features/game/pending-writes";
import { restorePendingWrites } from "@/lib/features/game/pending-writes-persistence";
import { localStoragePendingWrites } from "@/lib/features/game/pending-writes-storage";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import type { PendingEntry } from "@/lib/features/game/types";
import { makeStore, type AppStore } from "@/lib/redux/store";
import { rallyWonBy } from "@test/support/fixtures/rallies";
import { deferred } from "@test/support/gates";
import { SwrIsolation } from "@test/support/react/swr-isolation";

import { answerEntries, type EntryPut } from "@test/support/msw/entries";
import { server } from "@test/support/msw/server";

let currentUserId: string | null = "user-a";
const answerCurrentUser = () =>
  server.use(
    http.get("/api/auth/get-session", () =>
      currentUserId === null
        ? HttpResponse.error()
        : HttpResponse.json({ user: { id: currentUserId } }),
    ),
    http.get("/api/users", () =>
      currentUserId === null
        ? HttpResponse.error()
        : HttpResponse.json({ id: currentUserId }),
    ),
  );

const entry = (id: string) =>
  ({
    type: EntryType.RALLY,
    id,
    seq: 0,
    ...rallyWonBy("home"),
  }) as PendingEntry["entry"];

const lineup = {
  options: { liberoReplaceMode: 0, liberoReplacePosition: "" },
  starting: [{ gamePlayerId: "p1", position: "OH" }],
  liberos: [],
  substitutes: [{ gamePlayerId: "p2", position: "OH" }],
};
const emptySet = () => ({
  result: null,
  startingLineups: { home: lineup },
  entries: [],
});

const storedGame = () => ({
  id: "game-1",
  result: null,
  sets: [emptySet(), emptySet()],
});

const confirmed = (...ids: string[]) => ({ entries: ids.map(entry) });

const unavailable = () =>
  HttpResponse.json(
    { code: "TRANSIENT", reason: "NETWORK_ERROR" },
    { status: 503 },
  );

const serve = (
  respond: (put: { si: number; n: number }) => Response | Promise<Response>,
) => {
  server.use(
    http.get("/api/games/game-1", () => HttpResponse.json(storedGame())),
  );
  return answerEntries(({ si }, n) => respond({ si: Number(si), n }));
};

const sent = (puts: EntryPut[]) =>
  puts.map(({ si, body }) => ({
    si: Number(si),
    ids: (body as { id: string }[]).map((e) => e.id),
  }));

const realSetTimeout = globalThis.setTimeout;
const advanceUntil = async (condition: () => boolean) => {
  for (let i = 0; i < 400 && !condition(); i++) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    await new Promise((resolve) => realSetTimeout(resolve, 2));
  }
  expect(condition()).toBe(true);
};
const advanceUntilSettled = (promise: Promise<unknown>) => {
  let settled = false;
  void promise.finally(() => {
    settled = true;
  });
  return advanceUntil(() => settled);
};

let store: AppStore;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <Provider store={store}>
    <SwrIsolation>
      <PendingWriteSender />
      {children}
    </SwrIsolation>
  </Provider>
);

const renderQueue = () =>
  renderHook(
    () => ({
      queue: usePendingWrites("game-1"),
      game: useGame("game-1"),
      user: useUser(),
    }),
    { wrapper },
  );

const renderSignedIn = async () => {
  const view = renderQueue();
  await waitFor(() =>
    expect(view.result.current.user.user?.id).toBe(currentUserId),
  );
  return view;
};

const pendingIds = () =>
  store.getState().pendingWrites.pending.map((p) => p.entry.id);

const enqueueDirectly = (id: string, setIndex: number) =>
  store.dispatch(
    pendingWritesActions.enqueued({
      entry: entry(id),
      gameId: "game-1",
      setIndex,
      userId: currentUserId ?? undefined,
    }),
  );

beforeEach(() => {
  currentUserId = "user-a";
  answerCurrentUser();
  localStorage.clear();
  store = makeStore();
});

describe("usePendingWrites", () => {
  it("keeps another recorder’s entries until that recorder returns", async () => {
    const puts = serve(() => HttpResponse.json(confirmed("e1")));
    const { result: asA, unmount: leaveA } = await renderSignedIn();
    act(() =>
      asA.current.queue.enqueue(
        0,
        {
          ...entry("e1"),
          at: "2026-10-27T01:02:03.000Z",
        } as PendingEntry["entry"],
        false,
      ),
    );
    leaveA();
    store = makeStore();
    await restorePendingWrites(store.dispatch, localStoragePendingWrites);
    currentUserId = "user-b";
    const { result: asB, unmount: leaveB } = await renderSignedIn();
    await act(async () => {
      await asB.current.queue.flush();
    });
    expect(sent(puts)).toEqual([]);
    expect(pendingIds()).toEqual(["e1"]);
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem("pending-writes")!).items).toEqual(
        expect.arrayContaining([expect.objectContaining({ userId: "user-a" })]),
      ),
    );
    leaveB();
    currentUserId = "user-a";
    const { result: asAAgain, unmount: leaveAAgain } = await renderSignedIn();
    await act(async () => {
      await asAAgain.current.queue.flush();
    });
    expect(sent(puts)).toEqual([{ si: 0, ids: ["e1"] }]);
    expect(pendingIds()).toEqual([]);
    leaveAAgain();
  });
  it("binds an entry recorded offline to the last signed-in user", async () => {
    serve(() => HttpResponse.error());
    (await renderSignedIn()).unmount();
    currentUserId = null;
    const { result } = renderQueue();
    await waitFor(() => expect(result.current.user.error).toBeDefined());

    act(() => result.current.queue.enqueue(0, entry("e1"), false));

    expect(store.getState().pendingWrites.pending).toMatchObject([
      { entry: { id: "e1" }, userId: "user-a" },
    ]);
  });
  it("sends an entry recorded before any session was seen with whoever signs in", async () => {
    const puts = serve(() => HttpResponse.json(confirmed("e1")));
    store.dispatch(
      pendingWritesActions.enqueued({
        entry: entry("e1"),
        gameId: "game-1",
        setIndex: 0,
      }),
    );
    currentUserId = "user-b";
    const { result } = await renderSignedIn();
    await act(async () => {
      await result.current.queue.flush();
    });
    expect(sent(puts)).toEqual([{ si: 0, ids: ["e1"] }]);
    expect(pendingIds()).toEqual([]);
  });
  it("enqueue + flush sends the entry once, writes the server's entries to the game and empties the queue", async () => {
    const puts = serve(() => HttpResponse.json(confirmed("e1")));
    const { result } = renderQueue();
    await waitFor(() => expect(result.current.game.game).toBeDefined());

    act(() => result.current.queue.enqueue(0, entry("e1"), false));
    await act(async () => {
      await result.current.queue.flush();
    });

    expect(sent(puts)).toEqual([{ si: 0, ids: ["e1"] }]);
    expect(pendingIds()).toEqual([]);
    await waitFor(() =>
      expect(result.current.game.game?.sets[0]?.entries).toEqual([entry("e1")]),
    );
  });

  it("keeps a rally stored meanwhile when the match read after a lost answer is older", async () => {
    const puts = serve(({ n }) =>
      n === 1 ? HttpResponse.json(confirmed("e1")) : unavailable(),
    );
    const { result } = await renderSignedIn();
    await waitFor(() => expect(result.current.game.game).toBeDefined());
    act(() => result.current.queue.enqueue(0, entry("e1"), false));
    await act(async () => {
      await result.current.queue.flush();
    });

    await act(async () => {
      await result.current.queue.sendNow(1, {
        ...entry("e2"),
        at: "2026-10-27T01:02:03.000Z",
      } as PendingEntry["entry"]);
    });

    expect(puts.length).toBeGreaterThan(1);
    expect(result.current.game.game?.sets[0]?.entries).toEqual([entry("e1")]);
  });

  describe("after the server rejects a write", () => {
    const rejectedThenAccepted = () =>
      serve(({ n }) =>
        n === 1
          ? HttpResponse.json(
              { code: "VALIDATION", reason: "ENTRY_WINNER_CHANGED" },
              { status: 400 },
            )
          : HttpResponse.json(confirmed("e0", "e1")),
      );

    const queueRejected = async (isEdit: boolean) => {
      const puts = rejectedThenAccepted();
      const view = renderQueue();
      act(() => view.result.current.queue.enqueue(0, entry("e0"), isEdit));
      await act(async () => {
        await view.result.current.queue.flush();
      });
      return { puts, queue: () => view.result.current.queue };
    };

    it("sends a rally recorded after a rejected edit without the edit", async () => {
      const { puts, queue } = await queueRejected(true);

      act(() => queue().enqueue(0, entry("e1"), false));
      await act(async () => {
        await queue().flush();
      });

      expect(sent(puts)).toEqual([
        { si: 0, ids: ["e0"] },
        { si: 0, ids: ["e1"] },
      ]);
      expect(pendingIds()).toEqual(["e0"]);
    });

    it("does not resend a rejected edit when the recorder retries", async () => {
      const { puts, queue } = await queueRejected(true);

      await act(async () => {
        await queue().retry();
      });

      expect(sent(puts)).toHaveLength(1);
      expect(store.getState().pendingWrites.pending[0]?.nextAttemptAt).toBe(
        null,
      );
    });

    it("drops a rejected edit the recorder discards", async () => {
      const { queue } = await queueRejected(true);

      act(() => queue().discard("e0"));

      expect(pendingIds()).toEqual([]);
    });

    it("holds the set's later writes, unsent and not in progress, behind a rejected creation", async () => {
      const { puts, queue } = await queueRejected(false);

      act(() => queue().enqueue(0, entry("e1"), false));
      await act(async () => {
        await queue().flush();
      });
      act(() => queue().discard("e0"));

      expect(sent(puts)).toHaveLength(1);
      expect(pendingIds()).toEqual(["e0", "e1"]);
      expect(
        store.getState().pendingWrites.pending.map((p) => p.nextAttemptAt),
      ).toEqual([null, null]);
    });

    it("sends the held writes once the rejected creation is corrected", async () => {
      const { puts, queue } = await queueRejected(false);
      act(() => queue().enqueue(0, entry("e1"), false));
      await act(async () => {
        await queue().flush();
      });

      act(() => queue().enqueue(0, entry("e0"), true));
      await act(async () => {
        await queue().flush();
      });

      expect(sent(puts).at(-1)).toEqual({ si: 0, ids: ["e1", "e0"] });
      expect(pendingIds()).toEqual([]);
    });
  });

  it("shows what the server holds once a refused substitution is dropped", async () => {
    const player = (gamePlayerId: string) => ({ gamePlayerId, position: "OH" });
    const swap = (seq: number, into: string, out: string) =>
      ({
        type: EntryType.SUBSTITUTION,
        id: `sub-${seq}`,
        seq,
        team: "home",
        players: { in: into, out },
      }) as PendingEntry["entry"];
    const stored = [swap(0, "p3", "p1")];
    server.use(
      http.get("/api/games/game-1", () =>
        HttpResponse.json({
          ...storedGame(),
          sets: [
            {
              result: null,
              startingLineups: {
                home: {
                  ...lineup,
                  starting: [player("p1"), player("p2")],
                  substitutes: [player("p3"), player("p4")],
                },
              },
              entries: stored,
            },
          ],
        }),
      ),
    );
    answerEntries(({ body }) => {
      const entries = body as PendingEntry["entry"][];
      if (entries.some(({ id }) => id === "sub-0"))
        return HttpResponse.json(
          { code: "VALIDATION", reason: "INVALID_SUBSTITUTION" },
          { status: 400 },
        );
      stored.push(...entries);
      return HttpResponse.json({ entries });
    });
    const { result } = await renderSignedIn();
    await waitFor(() => expect(result.current.game.game).toBeDefined());
    const onCourt = () =>
      currentLineups(result.current.game.game!.sets[0]!).home.starting.map(
        ({ gamePlayerId }) => gamePlayerId,
      );
    const send = async (entry: PendingEntry["entry"], isEdit: boolean) => {
      act(() => result.current.queue.enqueue(0, entry, isEdit));
      await act(async () => {
        await result.current.queue.flush();
      });
    };

    await send(swap(0, "p3", "nobody"), true);
    await send(swap(1, "p4", "p2"), false);

    expect(onCourt()).toEqual(["p1", "p4"]);
    expect(store.getState().pendingWrites.pending).toMatchObject([
      { entry: { id: "sub-0" }, lastError: { reason: "INVALID_SUBSTITUTION" } },
    ]);

    act(() => result.current.queue.discard("sub-0"));

    await waitFor(() => expect(onCourt()).toEqual(["p3", "p4"]));
    expect(result.current.game.game!.sets[0]!.entries).toEqual(stored);
  });

  it.each([
    [
      "records the set-completion result when the response carries it",
      false,
      false,
    ],
    [
      "leaves the set-completion result untouched when the response omits it",
      undefined,
      undefined,
    ],
  ])("%s", async (_name, setCompletionConfirmed, expected) => {
    serve(() =>
      HttpResponse.json({ ...confirmed("e1"), setCompletionConfirmed }),
    );
    const { result } = renderQueue();

    act(() => result.current.queue.enqueue(0, entry("e1"), false));
    await act(async () => {
      await result.current.queue.flush();
    });

    expect(store.getState().setCompletion["game-1:0"]).toBe(expected);
  });

  it("reuses the store's send when the game remounts and the session arrives mid-send", async () => {
    const session = deferred();
    server.use(
      http.get("/api/users", async () => {
        await session.promise;
        return HttpResponse.json({ id: "user-a" });
      }),
    );
    const response = deferred();
    const puts = serve(async () => {
      await response.promise;
      return HttpResponse.json(confirmed("e1"));
    });
    const Owner = () => {
      usePendingWrites("game-1");
      return <output>{useUser().user?.id}</output>;
    };
    store.dispatch(
      pendingWritesActions.enqueued({
        gameId: "game-1",
        setIndex: 0,
        entry: entry("e1"),
      }),
    );
    const { rerender } = render(<Owner key="first" />, {
      wrapper,
      reactStrictMode: true,
    });
    await waitFor(() => expect(puts).toHaveLength(1));
    rerender(<Owner key="second" />);
    session.release();
    await screen.findByText("user-a");
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    expect(puts).toHaveLength(1);
    await act(async () => response.release());
    await waitFor(() => expect(pendingIds()).toEqual([]));
    expect(sent(puts)).toEqual([{ si: 0, ids: ["e1"] }]);
  });

  it("dedupes concurrent flush calls into a single in-flight request", async () => {
    const { promise, release } = deferred();
    const puts = serve(async () => {
      await promise;
      return HttpResponse.json(confirmed("e1"));
    });
    const { result } = renderQueue();

    act(() => result.current.queue.enqueue(0, entry("e1"), false));
    let first!: Promise<unknown>;
    let second!: Promise<unknown>;
    act(() => {
      first = result.current.queue.flush();
      second = result.current.queue.flush();
    });
    await waitFor(() => expect(puts).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(puts).toHaveLength(1);

    await act(async () => {
      release();
      await Promise.all([first, second]);
    });
    expect(pendingIds()).toEqual([]);
  });

  describe("with backoff", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("schedules a background retry after a retryable failure and eventually writes once", async () => {
      const puts = serve(({ n }) =>
        n <= 3 ? unavailable() : HttpResponse.json(confirmed("e1")),
      );
      const { result } = renderQueue();

      act(() => result.current.queue.enqueue(0, entry("e1"), false));
      let flushed!: Promise<unknown>;
      act(() => {
        flushed = result.current.queue.flush();
      });
      await advanceUntilSettled(flushed);

      expect(puts).toHaveLength(
        PENDING_WRITE_IMMEDIATE_RETRY_DELAYS_MS.length + 1,
      );
      expect(store.getState().pendingWrites.pending[0]!.nextAttemptAt).not.toBe(
        null,
      );

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      await advanceUntil(() => pendingIds().length === 0);

      expect(puts).toHaveLength(4);
    });

    it("flushes an entry queued while offline exactly once when connectivity returns", async () => {
      const puts = serve(({ n }) =>
        n <= 3 ? unavailable() : HttpResponse.json(confirmed("e1")),
      );
      const { result } = renderQueue();

      act(() => result.current.queue.enqueue(0, entry("e1"), false));
      let flushed!: Promise<unknown>;
      act(() => {
        flushed = result.current.queue.flush();
      });
      await advanceUntilSettled(flushed);
      expect(puts).toHaveLength(3);
      expect(pendingIds()).toEqual(["e1"]);

      let online!: Promise<unknown>;
      act(() => {
        window.dispatchEvent(new Event("online"));
        online = result.current.queue.flush();
      });
      await advanceUntilSettled(online);

      expect(puts).toHaveLength(4);
      expect(pendingIds()).toEqual([]);
    });

    it("records each set's own failure reason on that set's entries", async () => {
      serve(({ si }) =>
        si === 0
          ? HttpResponse.json(
              { code: "AUTHENTICATION", reason: "SESSION_REQUIRED" },
              { status: 401 },
            )
          : unavailable(),
      );
      const { result } = await renderSignedIn();
      enqueueDirectly("e0", 0);
      act(() => result.current.queue.enqueue(1, entry("e1"), false));

      let flushed!: Promise<unknown>;
      act(() => {
        flushed = result.current.queue.flush();
      });
      await advanceUntilSettled(flushed);

      const byId = Object.fromEntries(
        store
          .getState()
          .pendingWrites.pending.map((p) => [p.entry.id, p.lastError]),
      );
      expect(byId.e0).toEqual({
        code: "AUTHENTICATION",
        reason: "SESSION_REQUIRED",
        status: 401,
      });
      expect(byId.e1).toEqual({
        code: "TRANSIENT",
        reason: "NETWORK_ERROR",
        status: 503,
      });
    });

    it("schedules a background retry for a set with a queued write", async () => {
      const puts = serve(({ n }) =>
        n <= 3 ? unavailable() : HttpResponse.json(confirmed("e0")),
      );
      enqueueDirectly("e0", 0);

      renderQueue();
      await advanceUntil(
        () =>
          puts.length === 3 &&
          store.getState().pendingWrites.pending[0]!.nextAttemptAt !== null &&
          store.getState().pendingWrites.pending[0]!.attempts > 0,
      );
      expect(puts).toHaveLength(3);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      await advanceUntil(() => pendingIds().length === 0);

      expect(puts).toHaveLength(4);
    });
  });

  it("flushes entries from every pending set in one call, each against its own endpoint", async () => {
    const puts = serve(({ si }) =>
      HttpResponse.json(confirmed(si === 0 ? "e0" : "e1")),
    );
    const { result } = await renderSignedIn();
    enqueueDirectly("e0", 0);
    act(() => result.current.queue.enqueue(1, entry("e1"), false));

    await act(async () => {
      await result.current.queue.flush();
    });

    expect(sent(puts)).toEqual([
      { si: 0, ids: ["e0"] },
      { si: 1, ids: ["e1"] },
    ]);
    expect(pendingIds()).toEqual([]);
  });
});

const ContextConsumer = () => {
  usePendingWritesContext();
  return null;
};

describe("PendingWritesContext: single owner", () => {
  it("fires exactly one background-retry request for one due entry, no matter how many components read the queue", async () => {
    const { promise, release } = deferred();
    const puts = serve(async () => {
      await promise;
      return HttpResponse.json(confirmed("e1"));
    });
    enqueueDirectly("e1", 0);

    const Owner = () => {
      const pendingWrites = usePendingWrites("game-1");
      return (
        <PendingWritesContext.Provider value={pendingWrites}>
          <ContextConsumer />
          <ContextConsumer />
          <ContextConsumer />
          <ContextConsumer />
        </PendingWritesContext.Provider>
      );
    };

    render(
      <Provider store={store}>
        <SwrIsolation>
          <PendingWriteSender />
          <Owner />
        </SwrIsolation>
      </Provider>,
    );

    await waitFor(() => expect(puts).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(puts).toHaveLength(1);

    await act(async () => {
      release();
    });
    await waitFor(() => expect(pendingIds()).toEqual([]));
  });
});

describe("flush ordering", () => {
  it("keeps the confirmed entry on screen at every render between the flush and the cleared queue", async () => {
    serve(() => HttpResponse.json(confirmed("e1")));
    const seen: string[][] = [];
    const { result } = renderHook(
      () => {
        const value = {
          queue: usePendingWrites("game-1"),
          game: useGame("game-1"),
        };
        seen.push(value.game.game?.sets[0]?.entries.map((e) => e.id) ?? []);
        return value;
      },
      { wrapper },
    );
    await waitFor(() => expect(result.current.game.game).toBeDefined());

    act(() => result.current.queue.enqueue(0, entry("e1"), false));
    const firstRender = seen.length;
    await act(async () => {
      await result.current.queue.flush();
    });
    await waitFor(() => expect(pendingIds()).toEqual([]));

    expect(seen.slice(firstRender).every((ids) => ids.includes("e1"))).toBe(
      true,
    );
  });
});
