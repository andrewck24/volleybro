import WorkspaceLayout from "@/app/(workspace)/layout";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import { makeStore } from "@/lib/redux/store";
import { deferred } from "@test/support/gates";
import { lastRally } from "@test/support/fixtures/finished-set";
import { server } from "@test/support/msw/server";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { act, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { Provider } from "react-redux";

vi.mock("next/navigation", () => ({
  usePathname: () => "/team/new",
}));

it("sends restored entries for both matches only after reconnect confirms their recorder", async () => {
  const store = makeStore();
  store.dispatch(
    pendingWritesActions.rehydrated({
      items: [
        {
          gameId: "first",
          setIndex: 1,
          userId: "owner",
          entry: {
            ...lastRally,
            id: "first-rally",
            at: "2026-01-01T00:00:00.000Z",
          },
        },
        {
          gameId: "second",
          setIndex: 0,
          userId: "owner",
          entry: {
            ...lastRally,
            id: "second-rally",
            at: "2026-01-01T00:00:00.000Z",
          },
          lastError: {
            status: 401,
            code: "AUTHENTICATION",
            reason: "SESSION_REQUIRED",
          },
        },
        {
          gameId: "first",
          setIndex: 1,
          userId: "cached",
          entry: {
            ...lastRally,
            id: "other-rally",
            at: "2026-01-01T00:00:00.000Z",
          },
        },
      ],
    }),
  );
  const online = deferred();
  const checkedOffline = deferred();
  let connected = false;
  const writes: unknown[] = [];
  server.use(
    http.get("/api/auth/get-session", async () => {
      if (!connected) {
        checkedOffline.release();
        return HttpResponse.error();
      }
      await online.promise;
      return HttpResponse.json({ user: { id: "owner" } });
    }),
    http.put("/api/games/:gameId/sets/entries", async ({ params, request }) => {
      const entries = (await request.json()) as (typeof lastRally)[];
      writes.push([
        params.gameId,
        new URL(request.url).searchParams.get("si"),
        entries.map(({ id }) => id),
      ]);
      return HttpResponse.json({ entries });
    }),
  );
  const cache = new Map([
    ["/api/users", { data: { user: { id: "cached" }, signInMarker: null } }],
  ]);
  render(
    <Provider store={store}>
      <SwrIsolation cache={cache as never}>
        <WorkspaceLayout>Workspace</WorkspaceLayout>
      </SwrIsolation>
    </Provider>,
  );
  expect(screen.getByText("Workspace")).toBeVisible();
  await checkedOffline.promise;
  expect(writes).toEqual([]);
  connected = true;
  await act(async () => window.dispatchEvent(new Event("online")));
  expect(writes).toEqual([]);
  online.release();

  await waitFor(() =>
    expect(
      store.getState().pendingWrites.pending.map((p) => p.entry.id),
    ).toEqual(["other-rally"]),
  );
  expect(writes).toEqual(
    expect.arrayContaining([
      ["first", "1", ["first-rally"]],
      ["second", "0", ["second-rally"]],
    ]),
  );
  expect(writes).toHaveLength(2);
  expect(cache.has("/api/games/first")).toBe(false);
  expect(cache.has("/api/games/second")).toBe(false);
}, 3000);
