import { render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { SWRConfig } from "swr";
import { SummaryDrawer } from "@/components/game/summary-drawer";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import type { GameView, PendingEntry } from "@/lib/features/game/types";
import { makeStore, type AppStore } from "@/lib/redux/store";
import { toEntryView } from "@test/support/fixtures/entries";
import { rallyTo } from "@test/support/fixtures/rallies";

const game: GameView = {
  id: "game-1",
  result: null,
  teamId: "team-1",
  info: { format: { maxSets: 5, decidingSetTargetScore: 15 } },
  teams: {
    home: {
      id: "t1",
      name: "Home",
      players: [{ id: "p1", name: "一", number: 4 }],
    },
    away: { id: "t2", name: "Away", players: [] },
  },
  sets: [
    {
      result: null,
      startingLineups: {
        home: { starting: [], substitutes: [], liberos: [] },
      },
      options: { serve: "home" },
      entries: [rallyTo(1, 0)],
    },
  ],
} as never;

const permanentFailure = {
  code: "VALIDATION",
  reason: "BAD_REQUEST",
  status: 400,
};

it("marks a queued rally the server rejected, on a row only the merge provides", async () => {
  const store: AppStore = makeStore();
  store.dispatch(
    pendingWritesActions.enqueued({
      entry: toEntryView(rallyTo(2, 0)) as PendingEntry["entry"],
      gameId: "game-1",
      setIndex: 0,
    }),
  );
  store.dispatch(
    pendingWritesActions.flushFailed({
      keys: ["e2"],
      retryable: false,
      lastError: permanentFailure as never,
    }),
  );

  render(
    <Provider store={store}>
      <SWRConfig
        value={{
          provider: () =>
            new Map([["/api/games/game-1", { data: game }]]) as never,
          fetcher: async () => game,
        }}
      >
        <SummaryDrawer gameId="game-1" state="expanded" />
      </SWRConfig>
    </Provider>,
  );

  await waitFor(() =>
    expect(screen.getAllByRole("button", { name: "修正" })).toHaveLength(1),
  );
});
