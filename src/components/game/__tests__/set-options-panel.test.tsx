import { SetOptionsPanel } from "@/components/game/set-options/panel";
import { Toaster } from "@/components/ui/toaster";
import { Position } from "@/entities/team";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import { lineupActions } from "@/lib/features/team/lineup-slice";
import { makeStore } from "@/lib/redux/store";
import { deferred } from "@test/support/gates";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Provider } from "react-redux";

import { server } from "@test/support/msw/server";

const mockRouterPush = vi.fn();
const mockRouterReplace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockRouterPush, replace: mockRouterReplace }),
}));

const lineup = {
  options: { liberoReplaceMode: 0, liberoReplacePosition: Position.NONE },
  starting: [],
  liberos: [],
  substitutes: [],
};

const game = {
  id: "rec-1",
  result: null,
  teamId: "team-1",
  info: { format: { maxSets: 3, targetScore: 21, decidingSetTargetScore: 15 } },
  teams: {
    home: { id: "team-1", name: "Home", players: [] },
    away: { name: "Away", players: [] },
  },
  sets: [],
};

const setUp = async (
  user = userEvent.setup(),
  setIndex = 0,
  replaceOnStart = false,
) => {
  const store = makeStore();
  act(() => {
    store.dispatch(lineupActions.initialize([lineup] as never));
  });
  const { unmount } = render(
    <Provider store={store}>
      <SwrIsolation>
        <SetOptionsPanel
          gameId="rec-1"
          setIndex={setIndex}
          isNewSet
          replaceOnStart={replaceOnStart}
          onSaved={vi.fn()}
        />
        <Toaster />
      </SwrIsolation>
    </Provider>,
  );
  const button = await screen.findByRole("button", { name: "開始新一局" });
  return { button, user, unmount };
};

describe("SetOptionsPanel submitting state", () => {
  beforeEach(() => {
    mockRouterPush.mockClear();
    mockRouterReplace.mockClear();
    server.use(http.get("/api/games/rec-1", () => HttpResponse.json(game)));
  });

  it("names the serving choices as serving, apart from the starting lineup", async () => {
    await setUp();

    expect(
      screen.getByRole("radio", { name: "我方先發球" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: "對方先發球" }),
    ).toBeInTheDocument();
  });

  it("disables the submit button and shows progress while saving, then posts the set and moves on", async () => {
    const { promise, release } = deferred();
    let body: unknown;
    let url!: URL;
    server.use(
      http.post("/api/games/rec-1/sets", async ({ request }) => {
        url = new URL(request.url);
        body = await request.json();
        await promise;
        return HttpResponse.json({
          ...game,
          sets: [{ result: null, options: { serve: "away" }, entries: [] }],
        });
      }),
    );

    const { button, user } = await setUp();
    expect(button).toBeEnabled();

    await user.click(button);

    await waitFor(() => expect(button).toBeDisabled());
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveTextContent("開始中");

    release();
    await waitFor(() => expect(button).toBeEnabled());

    expect(url.searchParams.get("si")).toBe("0");
    expect(body).toEqual({
      lineup,
      options: { serve: "away", time: expect.any(Object) },
      targetScore: 21,
    });
    expect(screen.queryByText("新一局已開始")).not.toBeInTheDocument();
    expect(mockRouterPush).toHaveBeenCalledWith("/game/rec-1/sets/0/entry");
  });

  it("replaces the previous set when starting from between sets", async () => {
    server.use(
      http.post("/api/games/rec-1/sets", () =>
        HttpResponse.json({
          ...game,
          sets: [{ result: null, options: { serve: "away" }, entries: [] }],
        }),
      ),
    );
    const { button, user } = await setUp(userEvent.setup(), 1, true);
    await user.click(button);
    await waitFor(() =>
      expect(mockRouterReplace).toHaveBeenCalledWith(
        "/game/rec-1/sets/1/entry",
      ),
    );
    expect(mockRouterPush).not.toHaveBeenCalled();
  });

  it("submits each new set with the time its form loaded", async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const bodies = new Map<string | null, unknown>();
    server.use(
      http.post("/api/games/rec-1/sets", async ({ request }) => {
        bodies.set(
          new URL(request.url).searchParams.get("si"),
          await request.json(),
        );
        return HttpResponse.json(game);
      }),
    );

    try {
      vi.setSystemTime(new Date(2026, 0, 1, 12, 15));
      const firstSet = await setUp(user);
      vi.setSystemTime(new Date(2026, 0, 1, 12, 30));
      await user.click(screen.getByRole("radio", { name: "我方先發球" }));
      await user.click(firstSet.button);
      await waitFor(() =>
        expect(bodies.get("0")).toMatchObject({
          lineup,
          options: { serve: "home", time: { start: "12:15", end: "" } },
        }),
      );
      firstSet.unmount();

      const nextSet = await setUp(user, 1);
      await user.click(nextSet.button);
      await waitFor(() =>
        expect(bodies.get("1")).toMatchObject({
          options: { time: { start: "12:30", end: "" } },
        }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("re-enables the button and reports the error after a failed save", async () => {
    server.use(
      http.post("/api/games/rec-1/sets", () =>
        HttpResponse.json(
          { code: "UNEXPECTED", reason: "UNEXPECTED" },
          { status: 500 },
        ),
      ),
    );

    const { button, user } = await setUp();
    await user.click(button);

    expect(
      await screen.findByRole("alertdialog", {
        name: ERROR_MESSAGES.SERVER_ERROR.title,
      }),
    ).toBeInTheDocument();
    expect(button).toBeEnabled();
    expect(mockRouterPush).not.toHaveBeenCalled();
  });
});
