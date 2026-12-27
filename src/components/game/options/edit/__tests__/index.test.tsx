import { Toaster } from "@/components/ui/toaster";
import { EntriesEditDialog } from "@/components/game/options/edit/dialog";
import { failedWriteAction } from "@/lib/features/game/pending-writes";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import { deferred } from "@test/support/gates";
import { gameActions } from "@/lib/features/game/game-slice";
import { scoringMoves } from "@/entities/scoring-moves";
import { game, rally } from "@test/support/fixtures/editing-game";
import { answerEntries } from "@test/support/msw/entries";
import {
  holdEditedWrite,
  renderEditingGame,
} from "@test/support/react/render-editing-game";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import { renderGame } from "@test/support/react/render-game";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse } from "msw";

const renderEntriesEdit = () =>
  renderEditingGame(<EntriesEditDialog gameId="game-1" />);

describe("EntriesEdit close control", () => {
  it("is the only header control and sits outside the title", async () => {
    renderEntriesEdit();

    const title = await screen.findByRole("heading", { name: "編輯逐球紀錄" });
    expect(within(title).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "關閉" })).toHaveLength(1);
  });

  it("closes the editor when tapped while idle", async () => {
    const user = userEvent.setup();
    const { store } = renderEntriesEdit();

    const close = await screen.findByRole("button", { name: "關閉" });
    expect(close).toBeEnabled();

    await user.click(close);

    expect(store.getState().game.editing.entryDraft.id).toBe("");
  });

  it("is disabled while a write is in flight, so it cannot be tapped away", async () => {
    const { store } = renderEntriesEdit();
    holdEditedWrite(store);

    expect(await screen.findByRole("button", { name: "關閉" })).toBeDisabled();
  });

  it("leaves the editor after a failed write and keeps that write queued for retry", async () => {
    const user = userEvent.setup();
    answerEntries(() =>
      HttpResponse.json({ code: "VALIDATION" }, { status: 400 }),
    );
    const { store } = renderEntriesEdit();
    await screen.findByRole("button", { name: "關閉" });
    act(() => {
      store.dispatch(
        gameActions.setEntryDraftHomeMove({
          mode: "editing",
          move: scoringMoves[4]!,
        }),
      );
    });
    await user.click(await screen.findByTestId("preview-trigger"));
    const key = store.getState().game.editing.entryDraft.id;
    await waitFor(() =>
      expect(failedWriteAction(store.getState().pendingWrites, key)).toBe(
        "discard",
      ),
    );

    await user.click(screen.getByRole("button", { name: "關閉" }));

    await waitFor(() =>
      expect(store.getState().game.editing.entryDraft.id).toBe(""),
    );
    expect(failedWriteAction(store.getState().pendingWrites, key)).toBe(
      "discard",
    );
  });
});

describe("EntriesEdit rally submission", () => {
  it("writes the edited rally under its id and seq, then closes the editor", async () => {
    const user = userEvent.setup();
    const puts = answerEntries(() =>
      HttpResponse.json({ entries: [{ id: "e1", seq: 0 }] }),
    );
    const { store } = renderEntriesEdit();
    await screen.findByRole("button", { name: "關閉" });
    act(() => {
      store.dispatch(
        gameActions.setEntryDraftHomeMove({
          mode: "editing",
          move: scoringMoves[4]!,
        }),
      );
    });

    await user.click(await screen.findByTestId("preview-trigger"));

    await waitFor(() =>
      expect(store.getState().game.editing.entryDraft.id).toBe(""),
    );
    await waitFor(() =>
      expect(store.getState().pendingWrites.pending).toHaveLength(0),
    );
    expect(puts).toHaveLength(1);
    expect(puts[0]!.body).toMatchObject([{ id: "e1", seq: 0 }]);
  });

  it("keeps the rally's id and seq when the player is changed before submitting", async () => {
    const user = userEvent.setup();
    const puts = answerEntries(() =>
      HttpResponse.json({ entries: [{ id: "e1", seq: 0 }] }),
    );
    const { store } = renderEntriesEdit();
    await screen.findByRole("button", { name: "關閉" });
    act(() => {
      store.dispatch(
        gameActions.setEntryDraftPlayer({ mode: "editing", id: "p1", zone: 1 }),
      );
      store.dispatch(
        gameActions.setEntryDraftHomeMove({
          mode: "editing",
          move: scoringMoves[4]!,
        }),
      );
    });

    await user.click(await screen.findByTestId("preview-trigger"));

    await waitFor(() =>
      expect(store.getState().pendingWrites.pending).toHaveLength(0),
    );
    expect(puts).toHaveLength(1);
    expect(puts[0]!.body).toMatchObject([{ id: "e1", seq: 0 }]);
  });
});

describe("EntriesEdit after a write that first fails with a server error", () => {
  afterEach(() => vi.useRealTimers());

  it("closes the editor when the background retry finally succeeds", async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const puts = answerEntries((_, attempt) =>
      attempt <= 3
        ? HttpResponse.json({ code: "UNKNOWN" }, { status: 503 })
        : HttpResponse.json({ entries: [{ id: "e1", seq: 0 }] }),
    );
    const { store } = renderEntriesEdit();
    await screen.findByRole("button", { name: "關閉" });
    act(() => {
      store.dispatch(
        gameActions.setEntryDraftHomeMove({
          mode: "editing",
          move: scoringMoves[4]!,
        }),
      );
    });

    await user.click(await screen.findByTestId("preview-trigger"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(store.getState().game.editing.entryDraft.id).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    await waitFor(() =>
      expect(store.getState().game.editing.entryDraft.id).toBe(""),
    );
    expect(puts).toHaveLength(4);
  });
});

describe("EntriesEdit while the entry's own creation write is still queued", () => {
  it("stays open with the draft intact when that write finishes, and leaves once the edit is written", async () => {
    const user = userEvent.setup();
    const gate = deferred();
    const puts = answerEntries(async (_, attempt) => {
      if (attempt === 1) await gate.promise;
      return HttpResponse.json({ entries: [rally] });
    });
    const { store } = renderEntriesEdit();
    await screen.findByRole("button", { name: "關閉" });
    act(() => {
      store.dispatch(
        pendingWritesActions.enqueued({
          entry: rally as never,
          gameId: "game-1",
          setIndex: 0,
        }),
      );
      store.dispatch(
        gameActions.setEntryDraftHomeMove({
          mode: "editing",
          move: scoringMoves[4]!,
        }),
      );
    });
    await waitFor(() => expect(puts).toHaveLength(1));

    gate.release();
    await waitFor(() =>
      expect(store.getState().pendingWrites.pending).toHaveLength(0),
    );

    expect(store.getState().game.editing.entryDraft.id).toBeTruthy();
    expect(store.getState().game.editing.entryDraft.home.num).toBe(
      scoringMoves[4]!.num,
    );
    expect(screen.getByRole("button", { name: "關閉" })).toBeInTheDocument();

    await user.click(await screen.findByTestId("preview-trigger"));

    await waitFor(() =>
      expect(store.getState().game.editing.entryDraft.id).toBe(""),
    );
    expect(puts).toHaveLength(2);
  });
});

describe("EntriesEdit winner of a set's last rally", () => {
  const winning = {
    ...rally,
    home: { ...rally.home, score: 25 },
    away: { ...rally.away, score: 20 },
  };
  const earlier = {
    ...rally,
    id: "e0",
    home: { ...rally.home, score: 24 },
    away: { ...rally.away, score: 20 },
  };
  const finished = {
    ...game,
    sets: [
      {
        ...game.sets[0]!,
        targetScore: 25,
        result: { winner: "home" as const, endedBy: "score" as const },
        entries: [earlier, { ...winning, seq: 1 }],
      },
    ],
  };

  const openRally = async (entryIndex: number) => {
    const user = userEvent.setup();
    const puts = answerEntries(() =>
      HttpResponse.json({ entries: finished.sets[0]!.entries }),
    );
    const view = renderGame(
      <PendingWritesOwner>
        <EntriesEditDialog gameId="game-1" />
        <Toaster />
      </PendingWritesOwner>,
      finished,
      { editingEntryIndex: entryIndex },
    );
    await screen.findByRole("button", { name: "關閉" });
    await view.gameLoaded();
    act(() => {
      view.store.dispatch(
        gameActions.setPanel({ mode: "editing", panel: "home" }),
      );
    });
    await user.click(screen.getAllByRole("button", { name: "攻擊" })[1]!);
    return { ...view, user, puts };
  };

  const losingDraft = async () => {
    const view = await openRally(1);
    await view.user.click(screen.getAllByRole("button", { name: /^對方/ })[0]!);
    await view.user.click(screen.getByTestId("preview-trigger"));
    return view;
  };

  it("keeps the other side's moves closed for an earlier rally", async () => {
    const { store } = await openRally(0);

    expect(store.getState().game.editing.entryDraft.win).toBe(true);
    expect(
      (await screen.findAllByText("目前無法變更這一球的得分方")).length,
    ).toBeGreaterThan(0);
  });

  it("asks with the resulting scores before it opens the set again", async () => {
    const { puts, store } = await losingDraft();

    const question = await screen.findByRole("alertdialog", {
      name: "儲存並恢復第 1 局？",
    });
    expect(within(question).getByText("24")).toBeInTheDocument();
    expect(within(question).getByText("21")).toBeInTheDocument();
    expect(puts).toHaveLength(0);
    expect(store.getState().pendingWrites.pending).toHaveLength(0);
  });

  it("keeps the draft and can ask again after cancellation without writing", async () => {
    const { user, puts, store } = await losingDraft();

    await user.click(await screen.findByRole("button", { name: "取消" }));

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    await user.click(screen.getByTestId("preview-trigger"));
    expect(
      await screen.findByRole("alertdialog", { name: "儲存並恢復第 1 局？" }),
    ).toBeInTheDocument();
    expect(store.getState().game.editing.entryDraft.win).toBe(false);
    expect(store.getState().pendingWrites.pending).toHaveLength(0);
    expect(puts).toHaveLength(0);
  });

  it("writes the new winner once confirmed", async () => {
    const { user, puts, store } = await losingDraft();

    await user.click(
      await screen.findByRole("button", { name: "恢復第 1 局" }),
    );

    await waitFor(() =>
      expect(store.getState().game.editing.entryDraft.id).toBe(""),
    );
    expect(puts).toHaveLength(1);
    expect(puts[0]!.body).toMatchObject([
      { id: "e1", win: false, home: { score: 24 }, away: { score: 21 } },
    ]);
  });
});
