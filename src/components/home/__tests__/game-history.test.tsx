import { GameHistory } from "@/components/home/game-history";
import { createGame } from "@test/support/fixtures/entities";
import { server } from "@test/support/msw/server";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";

const summary = (
  id: string,
  isEarly: boolean,
  winner: "home" | "away" | "draw",
) => ({
  id,
  isEarly,
  result: { winner, endedBy: "manual" },
  info: createGame().info,
  teams: {
    home: { id: "team-1", name: "home", sets: 1, scores: [12] },
    away: { id: "team-2", name: "away", sets: 1, scores: [8] },
  },
});

beforeAll(() => {
  window.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
});

describe("the games list", () => {
  it("says in words which match ended early and shows a draw", async () => {
    server.use(
      http.get("/api/games", () =>
        HttpResponse.json({
          gameSummaries: [
            summary("game-1", true, "draw"),
            summary("game-2", false, "home"),
          ],
          hasMore: false,
          lastId: "game-2",
        }),
      ),
    );

    render(
      <SwrIsolation>
        <GameHistory
          teamId="team-1"
          isLoading={false}
          refreshError={undefined}
        />
      </SwrIsolation>,
    );

    expect(await screen.findByText("和局")).toBeVisible();
    const [early, played] = screen.getAllByRole("link");
    expect(early).toHaveTextContent("提前結束的比賽");
    expect(played).not.toHaveTextContent("提前結束的比賽");
  });

  it("says in words whether each match was won, lost or is in progress", async () => {
    server.use(
      http.get("/api/games", () =>
        HttpResponse.json({
          gameSummaries: [
            summary("game-1", false, "home"),
            summary("game-2", false, "away"),
            { ...summary("game-3", false, "home"), result: null },
          ],
          hasMore: false,
          lastId: "game-3",
        }),
      ),
    );

    render(
      <SwrIsolation>
        <GameHistory
          teamId="team-1"
          isLoading={false}
          refreshError={undefined}
        />
      </SwrIsolation>,
    );

    expect(await screen.findByText("獲勝")).toBeVisible();
    const [won, lost, open] = screen.getAllByRole("link");
    expect(won).toHaveTextContent("獲勝");
    expect(lost).toHaveTextContent("落敗");
    expect(open).toHaveTextContent("進行中");
    expect(won).toHaveAttribute("href", "/game/game-1");
    expect(lost).toHaveAttribute("href", "/game/game-2");
    expect(open).toHaveAttribute("href", "/game/game-3");
  });

  it("keeps both teams' set scores in one scroll area per match", async () => {
    server.use(
      http.get("/api/games", () =>
        HttpResponse.json({
          gameSummaries: [summary("game-1", false, "home")],
          hasMore: false,
          lastId: "game-1",
        }),
      ),
    );

    render(
      <SwrIsolation>
        <GameHistory
          teamId="team-1"
          isLoading={false}
          refreshError={undefined}
        />
      </SwrIsolation>,
    );

    const scores = await screen.findByTestId("set-scores");
    expect(scores).toHaveTextContent("128");
    expect(screen.getAllByTestId("set-scores")).toHaveLength(1);
  });
});
