import { UnsentNotice } from "@/components/game/unsent-notice";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import type { AppStore } from "@/lib/redux/store";
import {
  createScoredGame,
  createScoredSet,
} from "@test/support/fixtures/scored-game";
import { rallyTo } from "@test/support/fixtures/rallies";
import { server } from "@test/support/msw/server";
import {
  openRecordingPage,
  openOverviewPage,
} from "@test/support/react/open-game-page";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import { renderGame } from "@test/support/react/render-game";
import { act, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";

vi.mock("next/navigation", () => ({
  usePathname: () => "/game/game-1",
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}));

const ended = createScoredGame({
  ...createScoredSet(20, 15),
  result: { winner: "home", endedBy: "set" },
});

const entry = (id: string, home: number) => ({
  ...rallyTo(home, 15, id),
  at: "2026-12-24T00:00:00.000Z",
});

const stop = (
  store: AppStore,
  {
    id = "late",
    isEdit = false,
    status = 500,
    reason = "UNKNOWN",
    retryable = false,
  }: {
    id?: string;
    isEdit?: boolean;
    status?: number;
    reason?: string;
    retryable?: boolean;
  } = {},
) =>
  act(() => {
    store.dispatch(
      pendingWritesActions.enqueued({
        gameId: "game-1",
        setIndex: 0,
        entry: entry(id, 21),
        isEdit,
      } as never),
    );
    store.dispatch(
      pendingWritesActions.flushFailed({
        keys: [`${id}@2026-12-24T00:00:00.000Z`],
        retryable,
        lastError: {
          code: status === 500 ? "TRANSIENT" : "VALIDATION",
          reason,
          status,
        } as never,
      }),
    );
  });

const title = "第 1 局有 1 筆紀錄送不出去";

beforeEach(() => localStorage.clear());

describe.each([
  ["between sets", () => openRecordingPage(ended)],
  ["in the finished-set window", () => openOverviewPage(ended)],
])("records that were not sent, %s", (where, open) => {
  const showNotice = async (
    user: Awaited<ReturnType<typeof openOverviewPage>>["user"],
  ) => {
    if (where === "in the finished-set window")
      await user.click(
        screen.getByRole("button", {
          name: /^第 1 局 (獲勝|落敗|已結束|進行中)/,
        }),
      );
  };
  it("says how many and sends them again, keeping focus", async () => {
    const sent: unknown[] = [];
    server.use(
      http.put("/api/games/game-1/sets/entries", async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ entries: [entry("late", 21)] });
      }),
    );
    const { user, store } = await open();
    stop(store);
    await showNotice(user);

    expect(await screen.findByText(title)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "重試" }));

    await waitFor(() =>
      expect(screen.queryByText(title)).not.toBeInTheDocument(),
    );
    expect(sent).toHaveLength(1);
    expect(document.body).not.toHaveFocus();
  });

  it("shows no failure while another attempt is scheduled", async () => {
    const { store, user } = await open();
    stop(store, { retryable: true });
    await showNotice(user);

    expect(screen.queryByText(/送不出去/)).not.toBeInTheDocument();
  });

  it("offers to drop a refused edit instead of sending it again", async () => {
    const { user, store } = await open();
    stop(store, { isEdit: true, status: 400 });
    await showNotice(user);

    expect(await screen.findByText(title)).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "重試" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "捨棄" }));

    await waitFor(() =>
      expect(screen.queryByText(title)).not.toBeInTheDocument(),
    );
  });
});

describe("a notice already due when it appears", () => {
  it("is added to an existing live region, so a screen reader hears it", async () => {
    const { store, rerender, gameLoaded } = renderGame(null, ended as never);
    await gameLoaded();
    stop(store);

    rerender(
      <PendingWritesOwner>
        <UnsentNotice gameId="game-1" setIndex={0} />
      </PendingWritesOwner>,
    );

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(await screen.findByText(title)).toBeVisible();
  });
});

describe("a substitution the server refused", () => {
  it("says why and offers to drop the edit", async () => {
    const { store } = await openRecordingPage(ended);
    stop(store, {
      isEdit: true,
      status: 400,
      reason: "INVALID_SUBSTITUTION",
    });

    expect(await screen.findByText(title)).toBeVisible();
    expect(
      screen.getByText("換人與目前陣容不符，請捨棄這筆修改。"),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "捨棄" })).toBeVisible();
  });
});

describe("a rally the server refused", () => {
  it("links to the set's records from between sets", async () => {
    const { store } = await openRecordingPage(ended);
    stop(store, { status: 400 });

    expect(
      await screen.findByRole("link", { name: "到比賽總覽修正" }),
    ).toHaveAttribute("href", "/game/game-1");
    expect(
      screen.queryByRole("button", { name: "重試" }),
    ).not.toBeInTheDocument();
  });

  it("opens it for fixing from the list of sets", async () => {
    const { user, store } = await openOverviewPage(ended);
    stop(store, { status: 400 });

    const row = screen.getByRole("button", {
      name: /^第 1 局.*有 1 筆紀錄送不出去/,
    });
    expect(
      screen.queryByRole("button", { name: "修正" }),
    ).not.toBeInTheDocument();
    await user.click(row);
    await user.click(await screen.findByRole("button", { name: "修正" }));

    expect(
      await screen.findByRole("dialog", { name: /編輯逐球紀錄/ }),
    ).toBeVisible();
    expect(store.getState().game.editing.entryDraft.id).toBe("late");

    act(() => {
      store.dispatch(
        pendingWritesActions.flushSucceeded({
          keys: ["e2@2026-12-24T00:00:00.000Z"],
        }),
      );
    });
    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: /編輯逐球紀錄/ }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });
});
