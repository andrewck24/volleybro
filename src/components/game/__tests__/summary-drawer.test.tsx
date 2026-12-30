import { GameOptionsSummary } from "@/components/game/options/summary";
import {
  SummaryDrawer,
  SummaryDrawerCard,
  type IndexedEntry,
  type SummaryDrawerPreview,
} from "@/components/game/summary-drawer";
import type { EntryRecord } from "@/entities/game";
import { gameActions } from "@/lib/features/game/game-slice";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import type { EntryView, GamePlayerView } from "@/lib/features/game/types";
import { makeStore, type AppStore } from "@/lib/redux/store";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  FIXTURE_RECORDER_ID,
  createRecordedRally,
  toEntryView,
} from "@test/support/fixtures/entries";
import { createLineupGame } from "@test/support/fixtures/lineup-game";
import { Provider } from "react-redux";
import { SWRConfig } from "swr";

const players: GamePlayerView[] = [
  { id: "p1", name: "選手一", number: 4 },
  { id: "p2", name: "選手二", number: 7 },
];

let entryIdSeq = 0;
const makeEntry = (
  playerId: string,
  record: Partial<EntryRecord> = {},
): EntryView => {
  entryIdSeq += 1;
  return toEntryView(
    createRecordedRally({
      id: `entry-${entryIdSeq}`,
      seq: entryIdSeq,
      home: { action: "serve-point", gamePlayerId: playerId },
      away: { action: "reception-fault" },
      ...record,
    }),
  );
};

const allEntries = [makeEntry("p1"), makeEntry("p1"), makeEntry("p2")];
const indexed = (entries: EntryView[]): IndexedEntry[] =>
  entries.map((entry, originalIndex) => ({
    entry,
    originalIndex,
    score: { home: originalIndex + 1, away: 0 },
  }));

const makePreview = (
  overrides: Partial<SummaryDrawerPreview> = {},
): SummaryDrawerPreview => ({
  entry: allEntries[2]!,
  previousEntry: allEntries[1],
  score: { home: 3, away: 0 },
  previousScore: { home: 2, away: 0 },
  players,
  isEditing: true,
  isComplete: false,
  entryIndex: 3,
  ...overrides,
});

const baseProps = {
  entries: indexed(allEntries),
  totalEntries: allEntries.length,
  players,
};

const mousePointerEvent = (type: string, buttons: number) =>
  Object.assign(
    new MouseEvent(type, { bubbles: true, cancelable: true, buttons }),
    { pointerType: "mouse", pointerId: 1, isPrimary: true },
  );

const clickFollowingPointerCapture = (element: Element) => {
  const capture = vi
    .spyOn(HTMLElement.prototype, "setPointerCapture")
    .mockImplementation(() => {});
  const { elementFromPoint } = document;
  document.elementFromPoint = () => element;

  fireEvent(element, mousePointerEvent("pointerdown", 1));
  const clicked = (capture.mock.contexts.at(-1) as Element) ?? element;
  fireEvent(clicked, mousePointerEvent("pointerup", 0));
  fireEvent.click(clicked);

  document.elementFromPoint = elementFromPoint;
  capture.mockRestore();
};

describe("SummaryDrawerCard structure", () => {
  it("lets Tab leave the collapsed drawer for the recording controls", async () => {
    const user = userEvent.setup();
    render(
      <>
        <SummaryDrawerCard {...baseProps} entries={[]} state="idle" />
        <button type="button">Recording control</button>
      </>,
    );

    screen.getByRole("button", { name: "展開逐球紀錄" }).focus();
    await user.tab();

    expect(
      screen.getByRole("button", { name: "Recording control" }),
    ).toHaveFocus();
  });

  it("keeps Tab inside the expanded drawer and reaches an opened row's actions", async () => {
    const user = userEvent.setup();
    render(
      <>
        <SummaryDrawerCard {...baseProps} state="expanded" />
        <button type="button">Recording control</button>
      </>,
    );
    const oldestRow = within(screen.getAllByTestId("entry-row").at(-1)!);

    await user.click(oldestRow.getByRole("button", { expanded: false }));
    await user.tab();
    expect(oldestRow.getByRole("button", { name: "編輯" })).toHaveFocus();

    await user.tab();
    expect(screen.getByRole("button", { name: "收合逐球紀錄" })).toHaveFocus();
  });

  it.each(["summary-drawer-handle", "summary-drawer"])(
    "wraps Shift+Tab from %s to the last usable control while expanded",
    async (startId) => {
      const user = userEvent.setup();
      render(<SummaryDrawerCard {...baseProps} state="expanded" />);
      const oldestRow = within(screen.getAllByTestId("entry-row").at(-1)!);

      screen.getByTestId(startId).focus();
      await user.tab({ shift: true });

      expect(oldestRow.getByRole("button", { expanded: false })).toHaveFocus();
    },
  );

  it("holds Tab and Shift+Tab only while expanded, switching both ways", async () => {
    const user = userEvent.setup();
    const drawerBetweenControls = (state: "idle" | "expanded") => (
      <>
        <button type="button">Control before</button>
        <SummaryDrawerCard {...baseProps} entries={[]} state={state} />
        <button type="button">Control after</button>
      </>
    );
    const { rerender } = render(drawerBetweenControls("idle"));
    const handle = screen.getByTestId("summary-drawer-handle");
    const tabFromHandle = async (shift: boolean) => {
      handle.focus();
      await user.tab({ shift });
    };

    await tabFromHandle(true);
    expect(
      screen.getByRole("button", { name: "Control before" }),
    ).toHaveFocus();

    rerender(drawerBetweenControls("expanded"));
    await tabFromHandle(true);
    expect(handle).toHaveFocus();
    await tabFromHandle(false);
    expect(handle).toHaveFocus();

    rerender(drawerBetweenControls("idle"));
    await tabFromHandle(true);
    expect(
      screen.getByRole("button", { name: "Control before" }),
    ).toHaveFocus();
    await tabFromHandle(false);
    expect(screen.getByRole("button", { name: "Control after" })).toHaveFocus();
  });

  it("moves focus to the handle when the focused row leaves the expanded drawer", async () => {
    const { rerender } = render(
      <SummaryDrawerCard {...baseProps} state="expanded" />,
    );
    const newestRow = within(screen.getAllByTestId("entry-row")[0]!);
    newestRow.getByRole("button", { expanded: false }).focus();

    rerender(
      <SummaryDrawerCard
        {...baseProps}
        entries={baseProps.entries.slice(0, -1)}
        state="expanded"
      />,
    );

    expect(screen.getByRole("button", { name: "收合逐球紀錄" })).toHaveFocus();
  });

  it("leaves focus on the drawer itself, where WebKit puts it on a tap, until the drawer collapses", () => {
    const { rerender } = render(
      <SummaryDrawerCard {...baseProps} state="expanded" />,
    );
    const drawer = screen.getByRole("dialog", { name: "逐球紀錄" });
    const newestRow = within(screen.getAllByTestId("entry-row")[0]!);
    drawer.focus();

    fireEvent.click(newestRow.getByRole("button", { expanded: false }));
    expect(newestRow.getByRole("button", { expanded: true })).toBeVisible();
    expect(drawer).toHaveFocus();

    rerender(<SummaryDrawerCard {...baseProps} state="idle" />);
    expect(screen.getByRole("button", { name: "展開逐球紀錄" })).toHaveFocus();
  });

  it("moves Tab from the drawer itself to the handle, where WebKit would continue from the last tap", () => {
    render(<SummaryDrawerCard {...baseProps} state="expanded" />);
    const drawer = screen.getByRole("dialog", { name: "逐球紀錄" });
    drawer.focus();

    fireEvent.keyDown(drawer, { key: "Tab" });

    expect(screen.getByRole("button", { name: "收合逐球紀錄" })).toHaveFocus();
  });

  it("renders only the newest row in the collapsed peek", async () => {
    render(<SummaryDrawerCard {...baseProps} state="idle" />);

    const drawer = await screen.findByTestId("summary-drawer");
    expect(drawer).toHaveAttribute("data-state", "idle");
    expect(screen.getByTestId("summary-drawer-handle")).toBeInTheDocument();
    const rows = screen.getAllByTestId("summary-drawer-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent("7");
    expect(screen.queryByTestId("preview-card")).not.toBeInTheDocument();
  });

  it("expanded renders every committed entry as a row", async () => {
    render(<SummaryDrawerCard {...baseProps} state="expanded" />);

    expect(await screen.findByTestId("summary-drawer")).toBeInTheDocument();
    expect(screen.getAllByTestId("summary-drawer-row")).toHaveLength(3);
  });

  it("recording collapsed shows only the draft Preview bar; expanded shows it above the full list", async () => {
    const { rerender } = render(
      <SummaryDrawerCard {...baseProps} state="idle" preview={makePreview()} />,
    );

    expect(await screen.findByTestId("preview-card")).toBeInTheDocument();
    expect(screen.queryByTestId("summary-drawer-row")).not.toBeInTheDocument();

    rerender(
      <SummaryDrawerCard
        {...baseProps}
        state="expanded"
        preview={makePreview()}
      />,
    );
    expect(screen.getByTestId("preview-card")).toBeInTheDocument();
    expect(screen.getAllByTestId("summary-drawer-row")).toHaveLength(3);
  });

  it("handles an empty committed list without crashing", async () => {
    render(<SummaryDrawerCard {...baseProps} entries={[]} state="idle" />);

    expect(await screen.findByTestId("summary-drawer")).toBeInTheDocument();
    expect(screen.getByTestId("summary-drawer-handle")).toBeInTheDocument();
    expect(screen.queryByTestId("summary-drawer-row")).not.toBeInTheDocument();
  });
});

describe("SummaryDrawerCard handle / expansion", () => {
  it("clicking the handle calls onToggle", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(
      <SummaryDrawerCard {...baseProps} state="idle" onToggle={onToggle} />,
    );

    await user.click(await screen.findByTestId("summary-drawer-handle"));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("expands the drawer when a collapsed row is tapped", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(
      <SummaryDrawerCard {...baseProps} state="idle" onToggle={onToggle} />,
    );

    const rows = await screen.findAllByTestId("entry-row");
    await user.click(rows[0]!);

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(rows[0]).toHaveAttribute("data-expanded", "false");
  });

  it("expanded: tapping a row inline-expands it, and tapping another collapses the first (single-open)", async () => {
    const user = userEvent.setup();
    render(<SummaryDrawerCard {...baseProps} state="expanded" />);

    const rows = await screen.findAllByTestId("entry-row");
    await user.click(rows[0]!);
    expect(rows[0]).toHaveAttribute("data-expanded", "true");

    await user.click(rows[1]!);
    expect(rows[0]).toHaveAttribute("data-expanded", "false");
    expect(rows[1]).toHaveAttribute("data-expanded", "true");
  });

  it("leaves the collapsed drawer as it is on Escape", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(
      <SummaryDrawerCard {...baseProps} state="idle" onToggle={onToggle} />,
    );

    await user.keyboard("{Escape}");

    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "逐球紀錄" })).toBeVisible();
  });
});

describe("SummaryDrawerCard scrolling after a pull down", () => {
  const touchList = () => {
    render(<SummaryDrawerCard {...baseProps} state="expanded" />);
    const row = screen.getAllByTestId("summary-drawer-row")[0]!;
    const list = screen.getByTestId("summary-drawer-list");
    const at = (clientY: number) => ({ touches: [{ clientY }] });
    return {
      list,
      start: (y: number) => fireEvent.touchStart(row, at(y)),
      move: (y: number) => fireEvent.touchMove(row, at(y)),
    };
  };

  it("scrolls the list with a finger that pulls down and then moves up", () => {
    const { list, start, move } = touchList();

    start(300);
    move(310);
    expect(list.scrollTop).toBe(0);

    move(180);
    expect(list.scrollTop).toBe(120);
  });

  it("leaves a touch that only moves up to the browser", () => {
    const { list, start, move } = touchList();

    start(300);
    move(180);

    expect(list.scrollTop).toBe(0);
  });
});

describe("SummaryDrawerCard recorder and editor lines", () => {
  const recorderNames = new Map([
    ["rec-1", "記錄員甲"],
    ["ed-1", "編輯員乙"],
  ]);
  const expandRow = async (entry: EntryView) => {
    const user = userEvent.setup();
    render(
      <SummaryDrawerCard
        entries={indexed([entry])}
        totalEntries={1}
        players={players}
        recorderNames={recorderNames}
        state="expanded"
      />,
    );
    const row = await screen.findByTestId("entry-row");
    await user.click(row);
    return row;
  };

  it("shows who recorded an entry and when, in the viewer's local time", async () => {
    const row = await expandRow(
      makeEntry("p1", {
        recordedBy: "rec-1",
        recordedAt: new Date(2026, 0, 1, 14, 5),
      }),
    );

    expect(row).toHaveTextContent("記錄員甲 · 14:05");
    expect(row).not.toHaveTextContent("編輯 ·");
  });

  it("closes the row when its recorder line is clicked with a mouse", async () => {
    const row = await expandRow(makeEntry("p1", { recordedBy: "rec-1" }));

    clickFollowingPointerCapture(within(row).getByText(/記錄員甲/));

    expect(row).toHaveAttribute("data-expanded", "false");
  });

  it("adds an editor line when the entry was edited", async () => {
    const row = await expandRow(
      makeEntry("p1", {
        recordedBy: "rec-1",
        recordedAt: new Date(2026, 0, 1, 14, 5),
        editedBy: "ed-1",
        editedAt: new Date(2026, 0, 1, 14, 9),
      }),
    );

    expect(row).toHaveTextContent("記錄員甲 · 14:05");
    expect(row).toHaveTextContent("編輯員乙 編輯 · 14:09");
  });

  it("names a recorder who is no longer on the roster as a deleted player", async () => {
    const row = await expandRow(
      makeEntry("p1", {
        recordedBy: "gone",
        recordedAt: new Date(2026, 0, 1, 9, 30),
      }),
    );

    expect(row).toHaveTextContent("已刪除的球員 · 09:30");
  });
});

describe("SummaryDrawerCard backdrop overlay", () => {
  it("shows the app scrim while the drawer itself stays non-modal", async () => {
    const onToggle = vi.fn();
    document.body.style.pointerEvents = "";
    render(
      <SummaryDrawerCard {...baseProps} state="expanded" onToggle={onToggle} />,
    );

    const overlay = screen.getByTestId("summary-drawer-overlay");
    const drawer = screen.getByTestId("summary-drawer");
    expect(drawer).not.toHaveAttribute("aria-modal", "true");
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );
    await userEvent.click(overlay);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});

describe("SummaryDrawerCard Preview bar wiring (recording)", () => {
  it("tapping the Preview bar while editing and complete calls onSubmit, not onToggle", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const onSubmit = vi.fn();
    render(
      <SummaryDrawerCard
        {...baseProps}
        state="idle"
        preview={makePreview({ isEditing: true, isComplete: true })}
        onToggle={onToggle}
        onSubmit={onSubmit}
      />,
    );

    await user.click(await screen.findByTestId("preview-trigger"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("submits when the Preview bar is clicked with a mouse, whose click follows the captured pointer", async () => {
    const onSubmit = vi.fn();
    render(
      <SummaryDrawerCard
        {...baseProps}
        state="idle"
        preview={makePreview({ isEditing: true, isComplete: true })}
        onSubmit={onSubmit}
      />,
    );
    const bar = await screen.findByTestId("preview-trigger");

    clickFollowingPointerCapture(bar);

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("tapping the Preview bar while editing and incomplete does nothing", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const onSubmit = vi.fn();
    render(
      <SummaryDrawerCard
        {...baseProps}
        state="idle"
        preview={makePreview({ isEditing: true, isComplete: false })}
        onToggle={onToggle}
        onSubmit={onSubmit}
      />,
    );

    await user.click(await screen.findByTestId("preview-trigger"));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onToggle).not.toHaveBeenCalled();
  });
});

describe("SummaryDrawerCard failed-write marking", () => {
  it("marks only the failed row and hands its entry id to a discard", async () => {
    const user = userEvent.setup();
    const onEntryDiscard = vi.fn();
    const failedId = allEntries[1]!.id;
    render(
      <SummaryDrawerCard
        {...baseProps}
        state="expanded"
        failedWrites={new Map([[failedId, "discard"]])}
        onEntryDiscard={onEntryDiscard}
      />,
    );

    const slots = screen.getAllByTestId("entry-trailing-icon");
    expect(slots).toHaveLength(3);
    expect(slots[0]).toBeEmptyDOMElement();
    expect(within(slots[1]!).getByRole("img")).toHaveAccessibleName("送出失敗");
    expect(slots[2]).toBeEmptyDOMElement();

    const discardControls = screen.getAllByRole("button", { name: "捨棄" });
    expect(discardControls).toHaveLength(1);

    await user.click(discardControls[0]!);
    expect(onEntryDiscard).toHaveBeenCalledWith(failedId);
  });

  it("shows no failed-write control when nothing has failed", () => {
    render(<SummaryDrawerCard {...baseProps} state="expanded" />);

    for (const name of ["重試", "捨棄", "修正"])
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  });
});

const serverGame = {
  id: "game-1",
  teamId: "team-1",
  info: { format: { maxSets: 3, decidingSetTargetScore: 15 } },
  sets: [{ ...createLineupGame().sets[0]!, entries: allEntries }],
  teams: { home: { players } },
};

const renderDrawer = (store: AppStore, ui: React.ReactNode) =>
  render(
    <Provider store={store}>
      <SWRConfig
        value={{
          provider: () =>
            new Map([
              ["/api/games/game-1", { data: serverGame }],
              [
                "/api/teams/team-1/players",
                { data: [{ id: FIXTURE_RECORDER_ID, name: "隊員小明" }] },
              ],
            ]) as never,
          dedupingInterval: 0,
        }}
      >
        {ui}
      </SWRConfig>
    </Provider>,
  );

const initializedStore = () => {
  const store = makeStore();
  act(() => {
    store.dispatch(
      gameActions.initialize({ game: serverGame as never, setIndex: 0 }),
    );
  });
  return store;
};

describe("the score of each entry row", () => {
  it.each([
    [
      "the drawer of the recording page, newest first",
      <SummaryDrawer key="drawer" gameId="game-1" state="expanded" />,
      ["3", "0", "2", "0", "1", "0"],
    ],
    [
      "the summary of a set, oldest first",
      <GameOptionsSummary key="summary" gameId="game-1" />,
      ["1", "0", "2", "0", "3", "0"],
    ],
  ])("is the score after that entry in %s", (_name, ui, expected) => {
    renderDrawer(initializedStore(), ui);

    const badges = screen.getAllByText(/^\d+$/, {
      selector: "[data-score-badge]",
    });
    expect(badges.map((badge) => badge.textContent)).toEqual(expected);
  });
});

describe("SummaryDrawer", () => {
  it.each([
    [
      "offers a retry for a write refused for an expired session",
      { code: "AUTHENTICATION", reason: "SESSION_REQUIRED", status: 401 },
      false,
      "重試",
    ],
    [
      "offers a discard for an edit the server rejected",
      { code: "VALIDATION", reason: "ENTRY_WINNER_CHANGED", status: 400 },
      true,
      "捨棄",
    ],
    [
      "offers a fix for a creation the server rejected",
      { code: "VALIDATION", reason: "BAD_REQUEST", status: 400 },
      false,
      "修正",
    ],
  ])("%s", async (_name, lastError, isEdit, label) => {
    const store = initializedStore();
    act(() => {
      store.dispatch(
        pendingWritesActions.enqueued({
          entry: allEntries[1] as never,
          gameId: "game-1",
          setIndex: 0,
          isEdit,
        }),
      );
      store.dispatch(
        pendingWritesActions.flushFailed({
          keys: [allEntries[1]!.id],
          retryable: false,
          lastError: lastError as never,
        }),
      );
    });
    renderDrawer(store, <SummaryDrawer gameId="game-1" state="expanded" />);

    const controls = await screen.findAllByRole("button", { name: label });
    expect(controls).toHaveLength(1);
  });

  it("opens a rejected creation for editing from its fix control", async () => {
    const user = userEvent.setup();
    const store = initializedStore();
    act(() => {
      store.dispatch(
        pendingWritesActions.enqueued({
          entry: allEntries[1] as never,
          gameId: "game-1",
          setIndex: 0,
        }),
      );
      store.dispatch(
        pendingWritesActions.flushFailed({
          keys: [allEntries[1]!.id],
          retryable: false,
          lastError: { code: "VALIDATION", reason: "BAD_REQUEST", status: 400 },
        }),
      );
    });
    renderDrawer(store, <SummaryDrawer gameId="game-1" state="expanded" />);

    await user.click(await screen.findByRole("button", { name: "修正" }));

    expect(store.getState().game.editing.entryDraft.id).toBe(allEntries[1]!.id);
  });

  it("reads the failed rows from the queue without a selector that changes on every call", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      renderDrawer(
        initializedStore(),
        <SummaryDrawer gameId="game-1" state="expanded" />,
      );
      await screen.findAllByTestId("entry-row");

      expect(warn).not.toHaveBeenCalledWith(
        expect.stringContaining("returned a different result"),
        expect.anything(),
      );
    } finally {
      warn.mockRestore();
    }
  });

  it("editing an entry row switches the store to editing that entry", async () => {
    const store = initializedStore();
    renderDrawer(store, <SummaryDrawer gameId="game-1" state="expanded" />);

    const editButtons = await screen.findAllByTestId("entry-action-edit");
    fireEvent.click(editButtons[0]!);

    expect(store.getState().game.editing.entryDraft.id).toBe(allEntries[2]!.id);
  });

  it("names the recorder from the team roster", async () => {
    const user = userEvent.setup();
    renderDrawer(
      initializedStore(),
      <SummaryDrawer gameId="game-1" state="expanded" />,
    );

    const rows = await screen.findAllByTestId("entry-row");
    await user.click(rows[0]!);

    expect(rows[0]).toHaveTextContent("隊員小明 · ");
  });

  it("collapses to the peek instead of unmounting the drawer", async () => {
    const user = userEvent.setup();
    renderDrawer(initializedStore(), <SummaryDrawer gameId="game-1" />);

    const drawer = await screen.findByTestId("summary-drawer");
    expect(drawer).toHaveAttribute("data-state", "idle");
    expect(screen.getAllByTestId("summary-drawer-row")).toHaveLength(1);

    await user.click(screen.getByTestId("summary-drawer-handle"));
    expect(drawer).toHaveAttribute("data-state", "expanded");
    expect(screen.getAllByTestId("summary-drawer-row")).toHaveLength(3);

    await user.keyboard("{Escape}");
    expect(drawer).toHaveAttribute("data-state", "idle");
    expect(screen.getByTestId("summary-drawer")).toBe(drawer);
  });

  it("shows the in-progress draft as the Preview above the committed rows, and a tap on it submits when complete", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const store = initializedStore();
    act(() => {
      store.dispatch(
        gameActions.setEntryDraftPlayer({
          mode: "general",
          id: "p2",
          courtPosition: 1,
        }),
      );
    });
    renderDrawer(
      store,
      <SummaryDrawer gameId="game-1" state="expanded" onSubmit={onSubmit} />,
    );

    expect(await screen.findByTestId("preview-card")).toBeInTheDocument();
    expect(screen.getAllByTestId("summary-drawer-row")).toHaveLength(3);

    await user.click(screen.getByTestId("preview-trigger"));
    expect(onSubmit).not.toHaveBeenCalled();

    act(() => {
      store.dispatch(
        gameActions.setEntryDraftChoice({
          mode: "general",
          choice: "block-fault",
        }),
      );
      store.dispatch(
        gameActions.setEntryDraftCause({
          mode: "general",
          cause: { side: "away", action: "attack-point" },
        }),
      );
    });
    await user.click(screen.getByTestId("preview-trigger"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("resets preview state when the draft advances", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const { rerender } = render(
      <SummaryDrawerCard
        {...baseProps}
        state="expanded"
        preview={makePreview({ isComplete: true })}
        onSubmit={onSubmit}
      />,
    );

    await user.click(screen.getByTestId("preview-trigger"));
    expect(screen.queryByRole("img", { name: "送出" })).not.toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledTimes(1);

    rerender(
      <SummaryDrawerCard
        {...baseProps}
        state="expanded"
        preview={makePreview({
          entryIndex: 4,
          entry: allEntries[0]!,
          previousEntry: allEntries[2],
          isComplete: true,
        })}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByRole("img", { name: "送出" })).toBeInTheDocument();
    expect(screen.getByTestId("preview-trigger")).toHaveTextContent("4");
  });
});
