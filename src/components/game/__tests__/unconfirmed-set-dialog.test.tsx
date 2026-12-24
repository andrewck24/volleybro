import { PendingWriteSender } from "@/components/layout/pending-write-sender";
import { UnconfirmedSetDialog } from "@/components/game/unconfirmed-set-dialog";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import { setCompletionActions } from "@/lib/features/game/set-completion-slice";
import type { GameView } from "@/lib/features/game/types";
import { makeStore, type AppStore } from "@/lib/redux/store";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Provider } from "react-redux";
import { SWRConfig } from "swr";

import { gameWithSet, lastRally } from "@test/support/fixtures/finished-set";
import { server } from "@test/support/msw/server";
import { answerSignedInUser } from "@test/support/msw/user";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

let store: AppStore;
const renderDialog = (game: GameView) =>
  render(
    <Provider store={store}>
      <SWRConfig
        value={{
          provider: () =>
            new Map([["/api/games/game-1", { data: game }]]) as never,
          dedupingInterval: 0,
        }}
      >
        <PendingWriteSender />
        <UnconfirmedSetDialog gameId="game-1" setIndex={0} />
      </SWRConfig>
    </Provider>,
  );

beforeEach(() => {
  answerSignedInUser();
  store = makeStore();
});

describe("UnconfirmedSetDialog", () => {
  it("renders nothing once the set result is confirmed", () => {
    store.dispatch(
      setCompletionActions.recorded({
        gameId: "game-1",
        setIndex: 0,
        confirmed: true,
      }),
    );

    renderDialog(gameWithSet(true));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("exposes the pending status as the dialog description", () => {
    store.dispatch(
      pendingWritesActions.enqueued({
        entry: lastRally as never,
        gameId: "game-1",
        setIndex: 0,
      }),
    );

    renderDialog(gameWithSet(true));

    expect(
      screen.getByRole("alertdialog", {
        name: "正在記錄本局結果…",
        description: "正在儲存本局結果，請稍候。",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "重試" }),
    ).not.toBeInTheDocument();
  });

  it("shows the error voice and a retry button once attempts are exhausted", () => {
    store.dispatch(
      setCompletionActions.recorded({
        gameId: "game-1",
        setIndex: 0,
        confirmed: false,
      }),
    );

    renderDialog(gameWithSet(true));

    expect(
      screen.getByRole("alertdialog", {
        name: ERROR_MESSAGES.SERVER_ERROR.title,
        description: "本局結果還沒存好，這一局的球都在，只差這一步。",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "重試" })).toBeInTheDocument();
  });

  it("shows the same dialog on a cold start, detected from the fetched win alone", () => {
    renderDialog(gameWithSet(null));

    expect(
      screen.getByRole("alertdialog", {
        name: ERROR_MESSAGES.SERVER_ERROR.title,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "重試" })).toBeInTheDocument();
  });

  it("retrying resends the last rally entry and closes the dialog on success", async () => {
    const user = userEvent.setup();
    let sent: unknown;
    let url!: URL;
    server.use(
      http.put("/api/games/game-1/sets/entries", async ({ request }) => {
        url = new URL(request.url);
        sent = await request.json();
        return HttpResponse.json({
          entries: [lastRally],
          setCompletionConfirmed: true,
        });
      }),
    );
    store.dispatch(
      setCompletionActions.recorded({
        gameId: "game-1",
        setIndex: 0,
        confirmed: false,
      }),
    );

    renderDialog(gameWithSet(true));
    await user.click(screen.getByRole("button", { name: "重試" }));

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(url.searchParams.get("si")).toBe("0");
    expect(sent).toEqual([{ ...lastRally, at: expect.any(String) }]);
  });
});
