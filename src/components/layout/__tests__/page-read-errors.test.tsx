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

jest.mock("next/navigation", () => ({
  usePathname: () => "/team",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));
jest.mock("@/hooks/use-pending-writes", () => ({
  ...jest.requireActual("@/hooks/use-pending-writes"),
  usePendingWritesContext: () => ({ retry: jest.fn(), discard: jest.fn() }),
}));

const gameId = "game-1";
const teamId = "team-1";
const playerId = "player-1";

describe("page read failures", () => {
  afterEach(() => act(() => toast({}).dismiss()));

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
      () => <Game gameId={gameId} setIndex={0} />,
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
  ])("shows the failure once in %s", async (_page, renderPage, path) => {
    localStorage.clear();
    server.use(
      http.get("/api/users", () => HttpResponse.json(createUser())),
      http.get("/api/teams/team-1", () => HttpResponse.json(createTeam())),
      http.get("/api/teams/team-1/players", () => HttpResponse.json([])),
    );
    server.use(
      http.get(path, () =>
        HttpResponse.json(
          { code: "UNEXPECTED", reason: "UNHANDLED_ERROR" },
          { status: 500 },
        ),
      ),
    );

    render(
      <Provider store={makeStore()}>
        <SwrIsolation>
          <SWRProvider>
            {renderPage()}
            <Toaster />
          </SWRProvider>
        </SwrIsolation>
      </Provider>,
    );

    expect(
      await screen.findByRole("button", { name: "再試一次" }),
    ).toBeVisible();
    expect(screen.getAllByText("哎呀，發球掛網！")).toHaveLength(1);
  });
});
