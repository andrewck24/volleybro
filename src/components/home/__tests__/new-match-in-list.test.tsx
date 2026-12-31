import Home from "@/components/home";
import { ActionButton } from "@/components/layout/nav/action-button";
import { SWRProvider } from "@/components/layout/swr-provider";
import { Toaster } from "@/components/ui/toaster";
import type { GameSummaryView } from "@/lib/features/game/types";
import { overviewAddress } from "@/lib/match-address";
import { createTeam, createUser } from "@test/support/fixtures/entities";
import { createGameSummary } from "@test/support/fixtures/game-summaries";
import { deferred } from "@test/support/gates";
import { settleReads } from "@test/support/msw/pending-reads";
import { answerTeamRequests } from "@test/support/msw/team-handlers";
import { server } from "@test/support/msw/server";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { Cache } from "swr";

const mockRouterPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockRouterPush }),
}));

const NEW_MATCH_ID = "game-new";
const createdMatch = createGameSummary({ id: NEW_MATCH_ID, result: null });
const matchRecordedElsewhere = createGameSummary({
  id: "game-elsewhere",
  result: null,
});

const failure = () =>
  HttpResponse.json(
    { code: "UNEXPECTED", reason: "UNEXPECTED" },
    { status: 500 },
  );

const serveMatches = (games: GameSummaryView[]) => {
  const list = {
    games,
    holdReads: undefined as Promise<void> | undefined,
    failReads: false,
    failCreate: false,
  };
  server.use(
    http.get("/api/games", async () => {
      if (list.holdReads) await list.holdReads;
      if (list.failReads) return failure();
      return HttpResponse.json({
        gameSummaries: list.games,
        hasMore: false,
        lastId: list.games.at(-1)?.id ?? "",
      });
    }),
    http.post("/api/games", () => {
      if (list.failCreate) {
        list.games = [matchRecordedElsewhere, ...list.games];
        return failure();
      }
      list.games = [createdMatch, ...list.games];
      return HttpResponse.json({ id: NEW_MATCH_ID });
    }),
  );
  return list;
};

const renderHome = (cache: Cache, isHomeShown = true) => (
  <SwrIsolation cache={cache}>
    <SWRProvider>
      {isHomeShown && <Home />}
      <ActionButton teamId="team-1" />
      <Toaster />
    </SWRProvider>
  </SwrIsolation>
);

const createMatch = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: "新增比賽" }));
  const dialog = await screen.findByRole("dialog");
  await waitFor(() =>
    expect(
      within(dialog).getByRole("button", { name: "建立比賽" }),
    ).toBeEnabled(),
  );
  await user.click(within(dialog).getByRole("button", { name: "建立比賽" }));
};

const listed = (games: GameSummaryView[]) =>
  games.length
    ? screen.findByRole("link", { name: /獲勝/ })
    : screen.findByText("沒有比賽");

const createdMatchLink = () => screen.findByRole("link", { name: /進行中/ });

describe("a match created from the home page", () => {
  beforeEach(() => {
    localStorage.clear();
    mockRouterPush.mockClear();
    answerTeamRequests({
      user: createUser({ id: "user-1" }),
      teams: [createTeam({ id: "team-1" })],
    });
  });

  it.each([
    ["the list has matches", [createGameSummary({ id: "game-1" })]],
    ["the team has no match yet", []],
  ])("is listed on return to home when %s", async (_label, games) => {
    const user = userEvent.setup();
    const list = serveMatches(games);
    const cache: Cache = new Map();
    const { rerender } = render(renderHome(cache));
    await listed(games);

    const readAgain = deferred();
    list.holdReads = readAgain.promise;
    await createMatch(user);

    await waitFor(() =>
      expect(mockRouterPush).toHaveBeenCalledWith(
        overviewAddress(NEW_MATCH_ID),
      ),
    );
    rerender(renderHome(cache, false));
    readAgain.release();
    rerender(renderHome(cache));

    expect(await createdMatchLink()).toHaveAttribute(
      "href",
      overviewAddress(NEW_MATCH_ID),
    );
  });

  it("is listed on return to home when the list was off screen during creation", async () => {
    const user = userEvent.setup();
    const games = [createGameSummary({ id: "game-1" })];
    serveMatches(games);
    const cache: Cache = new Map();
    const { rerender } = render(renderHome(cache));
    await listed(games);

    rerender(renderHome(cache, false));
    await createMatch(user);
    await waitFor(() =>
      expect(mockRouterPush).toHaveBeenCalledWith(
        overviewAddress(NEW_MATCH_ID),
      ),
    );

    rerender(renderHome(cache));

    expect(await createdMatchLink()).toHaveAttribute(
      "href",
      overviewAddress(NEW_MATCH_ID),
    );
  });

  it("opens the overview and closes the drawer when reading the list again fails, and lists the match on return", async () => {
    const user = userEvent.setup();
    const games = [createGameSummary({ id: "game-1" })];
    const list = serveMatches(games);
    const cache: Cache = new Map();
    const { rerender } = render(renderHome(cache));
    await listed(games);

    list.failReads = true;
    await createMatch(user);
    await waitFor(() =>
      expect(mockRouterPush).toHaveBeenCalledWith(
        overviewAddress(NEW_MATCH_ID),
      ),
    );
    await settleReads();

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "哎呀，發球掛網！",
    );

    list.failReads = false;
    rerender(renderHome(cache, false));
    rerender(renderHome(cache));

    expect(await createdMatchLink()).toHaveAttribute(
      "href",
      overviewAddress(NEW_MATCH_ID),
    );
  });

  it("leaves the list as it was when creating the match fails", async () => {
    const user = userEvent.setup();
    const games = [createGameSummary({ id: "game-1" })];
    const list = serveMatches(games);
    list.failCreate = true;
    render(renderHome(new Map()));
    await listed(games);

    await createMatch(user);
    await screen.findByRole("alert");
    await settleReads();

    expect(mockRouterPush).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(screen.getByText("獲勝")).toBeInTheDocument();
    expect(screen.queryByText("進行中")).not.toBeInTheDocument();
  });
});
