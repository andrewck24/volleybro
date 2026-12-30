import { Toaster } from "@/components/ui/toaster";
import { EntriesEditDialog } from "@/components/game/options/edit/dialog";
import { failedWriteAction } from "@/lib/features/game/pending-writes";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import { deferred } from "@test/support/gates";
import { gameActions } from "@/lib/features/game/game-slice";
import type { Game } from "@/entities/game";
import { rally } from "@test/support/fixtures/editing-game";
import {
  createRecordedRally,
  createRecordedSubstitution,
} from "@test/support/fixtures/entries";
import { BACK, gameOf } from "@test/support/fixtures/record-rally";
import {
  chosen,
  move,
  send,
  tap,
  tapPlayer,
} from "@test/support/react/record-rally";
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
        gameActions.setEntryDraftChoice({
          mode: "editing",
          choice: "attack-point",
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
        gameActions.setEntryDraftChoice({
          mode: "editing",
          choice: "attack-point",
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
        gameActions.setEntryDraftPlayer({
          mode: "editing",
          id: "p2",
          courtPosition: 1,
        }),
      );
      store.dispatch(
        gameActions.setEntryDraftChoice({
          mode: "editing",
          choice: "attack-point",
        }),
      );
    });

    await user.click(await screen.findByTestId("preview-trigger"));

    await waitFor(() =>
      expect(store.getState().pendingWrites.pending).toHaveLength(0),
    );
    expect(puts).toHaveLength(1);
    expect(puts[0]!.body).toMatchObject([
      { id: "e1", seq: 0, home: { gamePlayerId: "p2" } },
    ]);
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
        gameActions.setEntryDraftChoice({
          mode: "editing",
          choice: "attack-point",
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
        gameActions.setEntryDraftChoice({
          mode: "editing",
          choice: "attack-point",
        }),
      );
    });
    await waitFor(() => expect(puts).toHaveLength(1));

    gate.release();
    await waitFor(() =>
      expect(store.getState().pendingWrites.pending).toHaveLength(0),
    );

    expect(store.getState().game.editing.entryDraft.id).toBeTruthy();
    expect(store.getState().game.editing.entryDraft.choice).toBe(
      "attack-point",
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
  const setWonAt = (
    targetScore: number,
    ...entries: ReturnType<typeof gameOf>["sets"][number]["entries"]
  ) => {
    const base = gameOf(entries);
    return {
      ...base,
      sets: [
        {
          ...base.sets[0]!,
          targetScore,
          result: { winner: "home" as const, endedBy: "score" as const },
        },
      ],
    };
  };
  const ourPoints = (count: number) =>
    Array.from({ length: count }, (_, seq) =>
      createRecordedRally({
        id: `e${seq + 1}`,
        seq,
        home: { action: "attack-point", gamePlayerId: "p1" },
      }),
    );

  const openEntry = async (edited: Game, editingEntryIndex: number) => {
    const puts = answerEntries(({ body }) =>
      HttpResponse.json({ entries: body }),
    );
    const view = renderGame(
      <PendingWritesOwner>
        <EntriesEditDialog gameId="game-1" />
        <Toaster />
      </PendingWritesOwner>,
      edited,
      { editingEntryIndex },
    );
    await screen.findByRole("button", { name: "關閉" });
    await view.gameLoaded();
    return { ...view, puts };
  };

  const loseWithPlayer = async () => {
    await tap("11 號 王小明 得失分紀錄");
    await move("loss", "攻擊");
    await tap("對方攔網");
  };
  const loseWithoutPlayer = async () => {
    await tapPlayer(BACK);
    await tap(/不指定球員$/);
    await tap("對方攻擊");
  };
  const sendDraft = () =>
    userEvent.click(screen.getByRole("img", { name: "送出" }));
  const findQuestion = () =>
    screen.findByRole("alertdialog", { name: "儲存並恢復第 1 局？" });

  it.each([
    [
      "with a player",
      loseWithPlayer,
      {
        home: { action: "attack-fault", gamePlayerId: "p1" },
        away: { action: "block-point" },
      },
    ],
    [
      "without a player",
      loseWithoutPlayer,
      { away: { action: "attack-point" } },
    ],
  ])(
    "gives the rally to the other side %s, after asking with the resulting scores",
    async (_name, lose, stored) => {
      const { puts, store } = await openEntry(setWonAt(2, ...ourPoints(2)), 1);
      await lose();
      await sendDraft();

      const question = await findQuestion();
      expect(within(question).getAllByText("1")).toHaveLength(2);
      expect(store.getState().pendingWrites.pending).toHaveLength(0);

      await userEvent.click(
        within(question).getByRole("button", { name: "恢復第 1 局" }),
      );

      await waitFor(() =>
        expect(screen.queryByText("編輯逐球紀錄")).not.toBeInTheDocument(),
      );
      expect(puts.map(({ body }) => body)).toEqual([
        [
          {
            type: "Rally",
            id: "e2",
            seq: 1,
            at: expect.any(String),
            ...stored,
          },
        ],
      ]);
    },
  );

  it("wins a last rally back for us without a player", async () => {
    const { puts } = await openEntry(
      setWonAt(
        2,
        ...ourPoints(4).slice(0, 3),
        createRecordedRally({
          id: "e4",
          seq: 3,
          away: { action: "attack-point" },
        }),
      ),
      3,
    );
    await tap("點選上方球員，或下方失分方");
    await tap(/對方自己失誤$/);
    await tap("對方發球失誤");

    expect(await send(puts)).toEqual({ away: { action: "serve-fault" } });
  });

  it("asks nothing when the other side is chosen and then taken back", async () => {
    const { puts } = await openEntry(setWonAt(2, ...ourPoints(2)), 1);
    await loseWithPlayer();
    await tap("11 號 王小明 得失分紀錄");
    await move("win", "攻擊");

    expect(chosen()).toEqual([]);
    expect(await send(puts)).toEqual({
      home: { action: "attack-point", gamePlayerId: "p1" },
    });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("keeps the draft and can ask again after a cancelled question", async () => {
    const { puts, store } = await openEntry(setWonAt(2, ...ourPoints(2)), 1);
    await loseWithPlayer();
    await sendDraft();
    await findQuestion();
    await tap("取消");
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );

    expect(chosen()).toEqual(["對方攔網"]);
    await sendDraft();
    expect(await findQuestion()).toBeInTheDocument();
    expect(store.getState().pendingWrites.pending).toHaveLength(0);
    expect(puts).toHaveLength(0);
  });

  it("keeps an earlier rally with the side that won it", async () => {
    await openEntry(setWonAt(2, ...ourPoints(2)), 0);
    await tap("11 號 王小明 得失分紀錄");
    await move("loss", "攻擊");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "目前無法變更這一球的得分方",
    );
    expect(
      screen.getByRole("button", { name: "11 號 王小明 得失分紀錄" }),
    ).toHaveAttribute("aria-current", "step");
  });

  it("saves without a question when the set was decided before that rally", async () => {
    const { puts } = await openEntry(setWonAt(2, ...ourPoints(4)), 3);
    await loseWithoutPlayer();

    expect(screen.getByTestId("preview-trigger")).toHaveTextContent(/^31/);
    expect(await send(puts)).toEqual({ away: { action: "attack-point" } });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("shows the court of a substitution made after the set was decided", async () => {
    await openEntry(
      setWonAt(
        2,
        ...ourPoints(2),
        createRecordedSubstitution({
          id: "e3",
          seq: 2,
          players: { in: "p7", out: "p1" },
        }),
      ),
      2,
    );

    expect(
      screen.getByText("11", { selector: "[data-player-card] p" }),
    ).toBeInTheDocument();
  });
});
