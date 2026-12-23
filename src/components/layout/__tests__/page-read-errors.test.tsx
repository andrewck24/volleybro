import Home from "@/components/home";
import { TabContainer } from "@/components/layout/tab-container";
import Menu from "@/components/user/menu";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import Game from "@/components/game";
import GameOverview from "@/components/game/overview";
import SetsOverview from "@/components/game/sets";
import { GameHistory } from "@/components/home/game-history";
import { SWRProvider } from "@/components/layout/swr-provider";
import TeamInfo from "@/components/team/info";
import Lineup from "@/components/team/lineup";
import { EditForm } from "@/components/team/players/edit-form";
import { PlayerInfo } from "@/components/team/players/info";
import { PlayersList } from "@/components/team/players/list";
import { TeamEntry } from "@/components/team/team-entry";
import { Toaster } from "@/components/ui/toaster";
import { toast } from "@/components/ui/use-toast";
import { makeStore } from "@/lib/redux/store";
import { act, render, screen } from "@testing-library/react";
import { createTeam, createUser } from "@test/support/fixtures/entities";
import { server } from "@test/support/msw/server";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { http, HttpResponse } from "msw";
import { Provider } from "react-redux";

let mockPathname = "/team";
jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

const gameId = "game-1";
const teamId = "team-1";
const playerId = "player-1";

const retryableError = () =>
  HttpResponse.json(
    { code: "UNEXPECTED", reason: "UNHANDLED_ERROR" },
    { status: 500 },
  );

const renderPage = (page: React.ReactNode) =>
  render(
    <Provider store={makeStore()}>
      <SwrIsolation>
        <SWRProvider>
          {page}
          <Toaster />
        </SWRProvider>
      </SwrIsolation>
    </Provider>,
  );

describe("page read failures", () => {
  beforeEach(() => {
    mockPathname = "/team";
    localStorage.clear();
  });
  afterEach(() => act(() => toast({}).dismiss()));

  it("keeps the toast when the only retry state is in a hidden tab", async () => {
    mockPathname = "/user";
    server.use(http.get("/api/users", retryableError));
    renderPage(
      <TabContainer
        home={<Home />}
        user={<Menu />}
        team={null}
        notifications={null}
      />,
    );

    expect(
      await screen.findByText("哎呀，發球掛網！", {
        selector: '[data-slot="ToastTitle"]',
      }),
    ).toBeVisible();
  });

  it.each([
    [
      "Home game history",
      () => (
        <GameHistory teamId={teamId} isLoading={false} refreshError={null} />
      ),
      "/api/games",
    ],
    [
      "game recording",
      () => (
        <PendingWritesOwner>
          <Game gameId={gameId} setIndex={0} />
        </PendingWritesOwner>
      ),
      "/api/games/game-1",
    ],
    [
      "game overview",
      () => <GameOverview gameId={gameId} />,
      "/api/games/game-1",
    ],
    ["sets", () => <SetsOverview gameId={gameId} />, "/api/games/game-1"],
    ["team entry", () => <TeamEntry />, "/api/users"],
    ["team info", () => <TeamInfo teamId={teamId} />, "/api/teams/team-1"],
    [
      "team lineup",
      () => <Lineup teamId={teamId} />,
      "/api/teams/team-1/players",
    ],
    [
      "players list",
      () => <PlayersList teamId={teamId} />,
      "/api/teams/team-1/players",
    ],
    [
      "player info",
      () => <PlayerInfo teamId={teamId} playerId={playerId} />,
      "/api/players/player-1",
    ],
    [
      "player edit",
      () => <EditForm teamId={teamId} playerId={playerId} />,
      "/api/players/player-1",
    ],
  ])("shows the failure once in %s", async (_page, page, path) => {
    server.use(
      http.get("/api/users", () => HttpResponse.json(createUser())),
      http.get("/api/teams/team-1", () => HttpResponse.json(createTeam())),
      http.get("/api/teams/team-1/players", () => HttpResponse.json([])),
    );
    server.use(http.get(path, retryableError));

    renderPage(page());

    expect(
      await screen.findByRole("button", { name: "再試一次" }),
    ).toBeVisible();
    expect(screen.getAllByText("哎呀，發球掛網！")).toHaveLength(1);
  });
});
