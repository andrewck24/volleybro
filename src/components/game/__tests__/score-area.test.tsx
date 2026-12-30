import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import { FIXTURE_RECORDER_ID } from "@test/support/fixtures/entries";
import {
  base,
  createScoredGame,
  createScoredSet,
  type ScoredGame,
} from "@test/support/fixtures/scored-game";
import { rallyTo } from "@test/support/fixtures/rallies";
import { deferred } from "@test/support/gates";
import { server } from "@test/support/msw/server";
import { openRecordingPage } from "@test/support/react/open-game-page";
import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}));

const TIP = "點比分，查看各局數據。";
const SCORE = /^查看數據/;

const openPage = (
  game = createScoredGame(createScoredSet(13, 9)),
  options?: Parameters<typeof openRecordingPage>[2],
) => openRecordingPage(game, 0, options);

beforeEach(() => localStorage.clear());

describe("the recording page's score area and settings button", () => {
  it("opens the statistics from the score and the settings from their button", async () => {
    const { user } = await openPage();

    await user.click(await screen.findByLabelText(SCORE));
    expect(screen.getByRole("dialog", { name: "數據" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "隊伍數據" })).toBeVisible();

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "數據" }),
      ).not.toBeInTheDocument(),
    );
    await user.click(screen.getByText("比賽設定"));
    expect(
      screen.getByRole("dialog", { name: "比賽設定" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: "隊伍數據" }),
    ).not.toBeInTheDocument();
  });

  it("opens on the set being recorded and counts an unsent rally", async () => {
    const game = createScoredGame(
      createScoredSet(25, 20, { win: true }),
      createScoredSet(3, 2),
    );
    const gate = deferred();
    server.use(
      http.put("/api/games/game-1/sets/entries", async ({ request }) => {
        await gate.promise;
        return HttpResponse.json({ entries: await request.json() });
      }),
    );
    const { store, user } = await openRecordingPage(game, 1);
    act(() => {
      store.dispatch(
        pendingWritesActions.enqueued({
          gameId: game.id,
          setIndex: 1,
          userId: FIXTURE_RECORDER_ID,
          entry: {
            ...rallyTo(4, 2, "pending"),
            at: "2026-01-01T10:00:00.000Z",
          },
        }),
      );
    });

    await user.click(await screen.findByLabelText(SCORE));

    const stats = within(screen.getByRole("dialog", { name: "數據" }));
    expect(stats.getByRole("heading", { name: "第 2 局數據" })).toBeVisible();
    expect(stats.getAllByText("2")).toHaveLength(2);

    await user.click(stats.getByRole("button", { name: "第 1 局" }));
    expect(stats.getByRole("heading", { name: "第 1 局數據" })).toBeVisible();
    await user.click(stats.getByRole("button", { name: "全場" }));
    expect(stats.getByRole("heading", { name: "全場數據" })).toBeVisible();

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "數據" }),
      ).not.toBeInTheDocument(),
    );
    await user.click(screen.getByLabelText(SCORE));
    expect(screen.getByRole("heading", { name: "第 2 局數據" })).toBeVisible();
    gate.release();
    await waitFor(() =>
      expect(store.getState().pendingWrites.pending).toHaveLength(0),
    );
  });

  it("names the score area with both teams, the score and the sets won", async () => {
    await openPage(createScoredGame(createScoredSet(12, 9)));

    const score = await screen.findByLabelText(SCORE);

    expect(score.tagName).toBe("BUTTON");
    expect(score).toHaveAccessibleName(
      `查看數據，${base.teams.home.name} 12 比 ${base.teams.away.name || "對手"} 9，局數 0 比 0`,
    );
  });

  it("keeps the sync indicator a control of its own", async () => {
    const { user, store } = await openPage();
    act(() => {
      store.dispatch(pendingWritesActions.storageUnavailable());
    });
    const score = await screen.findByLabelText(SCORE);
    const indicator = await screen.findByLabelText(/^本機空間已滿/);
    expect(
      within(score).queryByLabelText(/^本機空間已滿/),
    ).not.toBeInTheDocument();

    await user.click(indicator);

    expect(await screen.findByText("本機空間已滿")).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "數據" }),
    ).not.toBeInTheDocument();
  });
});

describe("the tip about the score area", () => {
  const visit = async (game?: ScoredGame) => {
    const view = await openPage(game);
    await screen.findByLabelText(SCORE);
    return view;
  };

  const countLaterShows = async () => {
    let shows = 0;
    for (let i = 0; i < 4; i += 1) {
      const { unmount } = await visit();
      if (screen.queryByText(TIP)) shows += 1;
      unmount();
    }
    return shows;
  };

  it("returns when ignored, but is shown at most three times", async () => {
    expect(await countLaterShows()).toBe(3);
  });

  it.each([
    ["知道了", () => screen.getByText("知道了")],
    ["the score", () => screen.getByLabelText(SCORE)],
  ])("never returns after pressing %s", async (_label, control) => {
    const { user, unmount } = await visit();
    await screen.findByText(TIP);

    await user.click(control());
    expect(screen.queryByText(TIP)).not.toBeInTheDocument();
    unmount();

    await visit();
    expect(screen.queryByText(TIP)).not.toBeInTheDocument();
  });

  it("goes away when a player is tapped, and the tap still selects the player", async () => {
    const { user, store, unmount } = await visit();
    await screen.findByText(TIP);
    const [number] = screen.getAllByText("1");

    await user.click(number!);

    expect(screen.queryByText(TIP)).not.toBeInTheDocument();
    expect(store.getState().game.general.entryDraft.player?.id).toBe(
      base.sets[0]!.startingLineups.home.starting[0]!.gamePlayerId,
    );
    unmount();

    await visit();
    expect(await screen.findByText(TIP)).toBeInTheDocument();
  });

  it("waits for a later visit when the page opens with a rally being entered", async () => {
    const { unmount } = await openPage(
      createScoredGame(createScoredSet(13, 9)),
      {
        selectedPlayerId: "p1",
      },
    );
    await screen.findByLabelText(SCORE);
    expect(screen.queryByText(TIP)).not.toBeInTheDocument();
    unmount();

    expect(await countLaterShows()).toBe(3);
  });

  it("does not count a visit to a finished set", async () => {
    const { unmount } = await openPage(
      createScoredGame(createScoredSet(25, 20, { win: true })),
    );
    await screen.findByText("新的一局");
    unmount();

    expect(await countLaterShows()).toBe(3);
  });
});
