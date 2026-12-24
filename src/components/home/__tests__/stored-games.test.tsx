import { GameHistory } from "@/components/home/game-history";
import { deriveSetsWon } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import { makeStore } from "@/lib/redux/store";
import { render, renderHook, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { Provider } from "react-redux";

import { server } from "@test/support/msw/server";
import { byScore } from "@test/support/fixtures/results";
import { SwrIsolation } from "@test/support/react/swr-isolation";

const team = { id: "t", name: "隊", sets: 0, scores: [] };
const summary = (id: string, win: boolean | null) => ({
  id,
  win,
  info: { name: id, scoring: { setCount: 3 } },
  teams: { home: team, away: team },
});

describe("games answered from a cache that predates stored results", () => {
  it("lists a finished match with its result", async () => {
    server.use(
      http.get("/api/games", () =>
        HttpResponse.json({
          gameSummaries: [
            summary("won", true),
            summary("lost", false),
            summary("open", null),
          ],
          hasMore: false,
          lastId: "open",
        }),
      ),
    );

    render(
      <SwrIsolation>
        <GameHistory teamId="t" isLoading={false} refreshError={undefined} />
      </SwrIsolation>,
    );

    expect(await screen.findByText("獲勝")).toBeInTheDocument();
    expect(screen.getByText("落敗")).toBeInTheDocument();
    expect(screen.getAllByText("進行中")).toHaveLength(1);
  });

  it("opens a match with its results, sets without a target included", async () => {
    server.use(
      http.get("/api/games/g", () =>
        HttpResponse.json({
          id: "g",
          win: false,
          info: { scoring: { setCount: 3 } },
          sets: [
            { win: true, entries: [] },
            { win: false, entries: [] },
            { win: false, entries: [] },
          ],
        }),
      ),
    );

    const { result } = renderHook(() => useGame("g"), {
      wrapper: ({ children }) => (
        <Provider store={makeStore()}>
          <SwrIsolation>{children}</SwrIsolation>
        </Provider>
      ),
    });

    await waitFor(() => expect(result.current.game).toBeDefined());
    expect(result.current.game!.result).toEqual(byScore(false));
    expect(deriveSetsWon(result.current.game!.sets)).toEqual({
      home: 1,
      away: 2,
    });
  });
});
