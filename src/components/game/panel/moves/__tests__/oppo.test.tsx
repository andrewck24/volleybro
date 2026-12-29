import {
  OppoMoves,
  useSubmitEntryDraft,
} from "@/components/game/panel/moves/oppo";
import { EntryType } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import { gameActions } from "@/lib/features/game/game-slice";
import { makeStore, type AppStore } from "@/lib/redux/store";
import { deferred } from "@test/support/gates";
import { createLineupGame } from "@test/support/fixtures/lineup-game";
import { answerEntries } from "@test/support/msw/entries";
import { Toaster } from "@/components/ui/toaster";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { server } from "@test/support/msw/server";
import { answerSignedInUser } from "@test/support/msw/user";
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Provider } from "react-redux";

const rally = {
  id: "e1",
  seq: 0,
  type: EntryType.RALLY,
  home: { action: "serve-point", gamePlayerId: "p1" },
  away: { action: "reception-fault" },
};
const [lineupSet] = createLineupGame().sets;
const gameWith = (entries: unknown[]) => ({
  id: "game-1",
  info: { format: { maxSets: 3, decidingSetTargetScore: 15 } },
  teams: { home: { players: [{ id: "p1", name: "選手一", number: 4 }] } },
  sets: [{ ...lineupSet!, entries }],
});

const useHarness = (mode: "general" | "editing") => ({
  submit: useSubmitEntryDraft("game-1", mode),
  game: useGame("game-1").game,
});

let store: AppStore;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <SwrIsolation>
    <Provider store={store}>
      <PendingWritesOwner>{children}</PendingWritesOwner>
      <Toaster />
    </Provider>
  </SwrIsolation>
);

const renderSubmitter = async (
  game: ReturnType<typeof gameWith>,
  options: { editingEntryIndex?: number } = {},
) => {
  store = makeStore();
  server.use(http.get("/api/games/game-1", () => HttpResponse.json(game)));
  store.dispatch(gameActions.initialize({ game: game as never, setIndex: 0 }));
  if (options.editingEntryIndex !== undefined) {
    store.dispatch(
      gameActions.setEditingEntryStatus({
        game: game as never,
        entryIndex: options.editingEntryIndex,
      }),
    );
  }
  const view = renderHook(
    () =>
      useHarness(
        options.editingEntryIndex === undefined ? "general" : "editing",
      ),
    { wrapper },
  );
  await waitFor(() => expect(view.result.current.game).toBeDefined());
  return view;
};

beforeEach(() => answerSignedInUser());

describe("useSubmitEntryDraft update path", () => {
  it("keeps the draft and queues nothing if the game has not loaded", async () => {
    const gate = deferred();
    const game = gameWith([rally]);
    server.use(
      http.get("/api/games/game-1", async () => {
        await gate.promise;
        return HttpResponse.json(game);
      }),
    );
    const puts = answerEntries(() => HttpResponse.json({ entries: [] }));
    store = makeStore();
    store.dispatch(
      gameActions.initialize({ game: game as never, setIndex: 0 }),
    );
    store.dispatch(
      gameActions.setEditingEntryStatus({ game: game as never, entryIndex: 0 }),
    );
    const { result } = renderHook(() => useHarness("editing"), { wrapper });
    const draft = store.getState().game.editing.entryDraft;

    await act(async () => {
      await result.current.submit();
    });

    expect(store.getState().game.editing.entryDraft).toEqual(draft);
    expect(store.getState().pendingWrites.pending).toHaveLength(0);
    expect(puts).toHaveLength(0);

    gate.release();
    await waitFor(() => expect(result.current.game).toBeDefined());
  });

  it("retains the edit draft when the write fails", async () => {
    answerEntries(() => HttpResponse.error());
    const { result } = await renderSubmitter(gameWith([rally]), {
      editingEntryIndex: 0,
    });
    act(() => {
      store.dispatch(
        gameActions.setEntryDraftChoice({
          mode: "editing",
          choice: { side: "home", action: "attack-point" },
        }),
      );
    });

    await act(async () => {
      await result.current.submit();
    });

    expect(store.getState().game.editing.entryDraft.id).toBeTruthy();
  });

  it("stages nothing while the draft is incomplete, so a retry cannot queue a half-filled rally", async () => {
    const puts = answerEntries(() => HttpResponse.json({ entries: [] }));
    const { result } = await renderSubmitter(gameWith([rally]), {
      editingEntryIndex: 0,
    });
    act(() => {
      store.dispatch(
        gameActions.setEntryDraftPlayer({ mode: "editing", id: "p1", zone: 1 }),
      );
    });

    await act(async () => {
      await result.current.submit();
    });

    expect(store.getState().pendingWrites.pending).toHaveLength(0);
    expect(puts).toHaveLength(0);
    expect(store.getState().game.editing.entryDraft.id).toBeTruthy();
  });

  it("clears the edit draft once the write succeeds", async () => {
    answerEntries(() => HttpResponse.json({ entries: [{ id: "e1", seq: 0 }] }));
    const { result } = await renderSubmitter(gameWith([rally]), {
      editingEntryIndex: 0,
    });

    await act(async () => {
      await result.current.submit();
    });

    expect(store.getState().game.editing.entryDraft.id).toBe("");
  });

  it("tells the recorder and queues nothing when the entry being edited is not a rally", async () => {
    const puts = answerEntries(() => HttpResponse.json({ entries: [] }));
    const timeout = {
      id: "e1",
      seq: 0,
      type: EntryType.TIMEOUT,
      team: "home",
    };
    const { result } = await renderSubmitter(gameWith([timeout]), {
      editingEntryIndex: 0,
    });
    act(() => {
      store.dispatch(
        gameActions.setEntryDraftPlayer({ mode: "editing", id: "p1", zone: 1 }),
      );
      store.dispatch(
        gameActions.setEntryDraftChoice({
          mode: "editing",
          choice: { side: "home", action: "attack-point" },
        }),
      );
    });

    await act(async () => {
      await result.current.submit();
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "這筆紀錄的類型無法變更",
    );
    expect(store.getState().game.editing.entryDraft.id).toBeTruthy();
    expect(store.getState().pendingWrites.pending).toHaveLength(0);
    expect(puts).toHaveLength(0);
  });
});

describe("useSubmitEntryDraft create path", () => {
  it("advances the draft past the recorded entry", async () => {
    answerEntries(() => HttpResponse.json({ entries: [{ id: "new-entry" }] }));
    const { result } = await renderSubmitter(gameWith([]));
    act(() => {
      store.dispatch(
        gameActions.setEntryDraftPlayer({ mode: "general", id: "p1", zone: 1 }),
      );
      store.dispatch(
        gameActions.setEntryDraftChoice({
          mode: "general",
          choice: { side: "home", action: "block-fault" },
        }),
      );
    });

    await act(async () => {
      await result.current.submit();
    });

    expect(store.getState().game.general.status.entryIndex).toBe(1);
    await waitFor(() =>
      expect(store.getState().pendingWrites.pending).toHaveLength(0),
    );
  });
});

describe("OppoMoves", () => {
  it("offers a stored rotation fault of ours as its only cause", () => {
    const stored = gameWith([
      { ...rally, home: { action: "rotation-fault" }, away: undefined },
    ]) as never;
    store = makeStore();
    store.dispatch(gameActions.initialize({ game: stored, setIndex: 0 }));
    store.dispatch(
      gameActions.setEditingEntryStatus({ game: stored, entryIndex: 0 }),
    );
    render(
      <Provider store={store}>
        <OppoMoves mode="editing" />
      </Provider>,
    );

    expect(screen.getAllByRole("button")).toEqual([
      screen.getByRole("button", { name: "我方輪轉失誤" }),
    ]);
  });

  it("stages an away move without submitting it", async () => {
    const puts = answerEntries(() => HttpResponse.json({ entries: [] }));
    store = makeStore();
    store.dispatch(
      gameActions.initialize({ game: gameWith([]) as never, setIndex: 0 }),
    );
    store.dispatch(
      gameActions.setEntryDraftPlayer({ mode: "general", id: "p1", zone: 1 }),
    );
    store.dispatch(
      gameActions.setEntryDraftChoice({
        mode: "general",
        choice: { side: "home", action: "block-fault" },
      }),
    );
    const prefilled = store.getState().game.general.entryDraft.cause;
    render(
      <Provider store={store}>
        <OppoMoves mode="general" />
      </Provider>,
    );

    await userEvent.click(
      screen.getByRole("button", {
        name: "我方攔網失誤",
      }),
    );

    expect(prefilled).toEqual({ side: "away", action: "attack-point" });
    expect(store.getState().game.general.entryDraft.cause).toEqual({
      side: "home",
      action: "block-fault",
    });
    expect(store.getState().pendingWrites.pending).toHaveLength(0);
    expect(puts).toHaveLength(0);
  });
});
