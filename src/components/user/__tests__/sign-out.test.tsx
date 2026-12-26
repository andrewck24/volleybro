import { PendingWriteSender } from "@/components/layout/pending-write-sender";
import { SWRProvider } from "@/components/layout/swr-provider";
import { Toaster } from "@/components/ui/toaster";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import { lastRally } from "@test/support/fixtures/finished-set";
import { Provider } from "react-redux";
import {
  recalledRecorder,
  rememberRecorder,
} from "@/lib/features/game/pending-writes-storage";
import { makeStore } from "@/lib/redux/store";
import SignInForm from "@/components/auth/sign-in/form";
import User from "@/components/user";
import { useActiveTeamId, useTeam } from "@/hooks/use-data";
import { localStorageActiveTeamPreference } from "@/lib/features/team/active-team-preference-storage";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";

import { createTeam, createUser } from "@test/support/fixtures/entities";
import { deferred } from "@test/support/gates";
import { answerTeamRequests } from "@test/support/msw/team-handlers";
import { server } from "@test/support/msw/server";
import { anyToast } from "@test/support/react/toasts";
import {
  stubBrokenCacheStorage,
  stubCacheStorage,
} from "@test/support/storage/cache-storage";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import {
  seedActiveTeamPreference,
  storedActiveTeamPreference,
} from "@test/support/storage/active-team-preference";

const mockRouterPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockRouterPush }),
  useSearchParams: () => new URLSearchParams(),
}));

const UserMenu = () => (
  <Provider store={makeStore()}>
    <User />
  </Provider>
);

const ActiveTeam = () => {
  const { teamId } = useActiveTeamId();
  return <output aria-label="active team">{teamId}</output>;
};

const TeamPage = () => {
  const { team } = useTeam("team-1");
  return <output aria-label="team page">{team?.name}</output>;
};

const startSignIn = async () => {
  const requested = deferred();
  server.use(
    http.post("/api/auth/sign-in/social", () => {
      requested.release();
      return HttpResponse.json({ url: "", redirect: false });
    }),
  );
  const { unmount } = render(<SignInForm />);
  await userEvent.click(screen.getByRole("button", { name: /google/i }));
  await requested.promise;
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /google/i })).toBeEnabled(),
  );
  unmount();
};

const openSignOutConfirmation = async () => {
  await userEvent.click(screen.getByRole("button", { name: "登出" }));
  return screen.findByRole("alertdialog", { name: "確定要登出嗎？" });
};

const confirmSignOut = async () => {
  const confirmation = await openSignOutConfirmation();
  await userEvent.click(
    within(confirmation).getByRole("button", { name: "登出" }),
  );
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("User sign-out", () => {
  beforeEach(() => {
    localStorage.clear();
    mockRouterPush.mockReset();
    server.use(
      http.get("/api/users", () =>
        HttpResponse.json(createUser({ id: "user-1" })),
      ),
      http.post("/api/auth/sign-out", () =>
        HttpResponse.json({ success: true }),
      ),
    );
  });

  it("asks for confirmation and stays signed in when cancelled", async () => {
    seedActiveTeamPreference("user-1", "team-1");
    render(
      <SwrIsolation>
        <UserMenu />
      </SwrIsolation>,
    );

    const confirmation = await openSignOutConfirmation();
    await userEvent.click(
      within(confirmation).getByRole("button", { name: "取消" }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(storedActiveTeamPreference()).not.toBeNull();
    expect(mockRouterPush).not.toHaveBeenCalled();
  });

  it.each([
    [true, "登出失敗，請再試一次"],
    [false, "目前沒有網路，連線後才能登出"],
  ])(
    "keeps the active team and recorder when sign-out fails (online=%s)",
    async (online, message) => {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(online);
      stubCacheStorage("apis");
      seedActiveTeamPreference("user-1", "team-1");
      rememberRecorder("user-1");
      answerTeamRequests({
        joinedTeamIds: ["team-1"],
        teams: [createTeam({ id: "team-1" })],
      });
      server.use(
        http.post("/api/auth/sign-out", () =>
          online
            ? HttpResponse.json({}, { status: 503 })
            : HttpResponse.error(),
        ),
      );

      render(
        <SwrIsolation>
          <UserMenu />
          <ActiveTeam />
        </SwrIsolation>,
      );
      await waitFor(() =>
        expect(screen.getByLabelText("active team")).toHaveTextContent(
          "team-1",
        ),
      );
      await confirmSignOut();

      await waitFor(() =>
        expect(screen.getByRole("alert")).toHaveTextContent(message),
      );
      expect(screen.getByLabelText("active team")).toHaveTextContent("team-1");
      expect(storedActiveTeamPreference()).not.toBeNull();
      expect(recalledRecorder()).toBe("user-1");
      expect(await caches.keys()).toEqual(["apis"]);
      expect(mockRouterPush).not.toHaveBeenCalled();
    },
  );

  it("clears the cached API answers and no other cache", async () => {
    stubCacheStorage("apis", "static-image-assets");
    render(
      <SwrIsolation>
        <UserMenu />
      </SwrIsolation>,
    );

    await confirmSignOut();

    await waitFor(() =>
      expect(mockRouterPush).toHaveBeenCalledWith("/auth/sign-in"),
    );
    expect(await caches.keys()).toEqual(["static-image-assets"]);
  });

  it("signs out when Cache Storage refuses", async () => {
    stubBrokenCacheStorage();
    render(
      <SwrIsolation>
        <UserMenu />
      </SwrIsolation>,
    );

    await confirmSignOut();

    await waitFor(() =>
      expect(mockRouterPush).toHaveBeenCalledWith("/auth/sign-in"),
    );
  });

  it("reads nothing with the ended session while the team views are still mounted", async () => {
    seedActiveTeamPreference("user-1", "team-1");
    answerTeamRequests({
      teams: [createTeam({ id: "team-1", name: "甲隊" })],
    });
    const readsAfterSignOut: string[] = [];
    let isSignedOut = false;
    server.use(
      http.post("/api/auth/sign-out", () => {
        isSignedOut = true;
        return HttpResponse.json({ success: true });
      }),
      http.get("/api/*", ({ request }) => {
        if (!isSignedOut) return;
        readsAfterSignOut.push(new URL(request.url).pathname);
        return HttpResponse.json(
          { code: "AUTHENTICATION", reason: "SESSION_REQUIRED" },
          { status: 401 },
        );
      }),
    );
    render(
      <SwrIsolation>
        <SWRProvider>
          <UserMenu />
          <ActiveTeam />
          <TeamPage />
          <Toaster />
        </SWRProvider>
      </SwrIsolation>,
    );
    await waitFor(() =>
      expect(screen.getByLabelText("team page")).toHaveTextContent("甲隊"),
    );

    await confirmSignOut();
    await waitFor(() =>
      expect(mockRouterPush).toHaveBeenCalledWith("/auth/sign-in"),
    );
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(readsAfterSignOut).toEqual([]);
    expect(anyToast()).toHaveLength(0);
  });

  it("sends the matches on this device before asking the server to sign out", async () => {
    const store = makeStore();
    const otherTab = makeStore();
    store.dispatch(
      pendingWritesActions.enqueued({
        gameId: "first",
        setIndex: 0,
        userId: "user-1",
        entry: { ...lastRally, id: "first", at: "2026-01-01T10:00:00.000Z" },
      }),
    );
    otherTab.dispatch(
      pendingWritesActions.enqueued({
        gameId: "second",
        setIndex: 1,
        userId: "user-1",
        entry: { ...lastRally, id: "second", at: "2026-01-01T10:00:00.000Z" },
      }),
    );
    const session = deferred();
    const request = deferred();
    const writes: string[] = [];
    const writesWhenSignedOut: string[] = [];
    server.use(
      http.get("/api/auth/get-session", async () => {
        await session.promise;
        return HttpResponse.json({ user: { id: "user-1" } });
      }),
      http.put(
        "/api/games/:id/sets/entries",
        async ({ params, request: put }) => {
          await request.promise;
          writes.push(
            `${params.id}:${new URL(put.url).searchParams.get("si")}`,
          );
          return HttpResponse.json({ entries: await put.json() });
        },
      ),
      http.post("/api/auth/sign-out", () => {
        writesWhenSignedOut.push(...writes);
        return HttpResponse.json({ success: true });
      }),
    );
    render(
      <SwrIsolation>
        <Provider store={store}>
          <PendingWriteSender />
          <User />
        </Provider>
      </SwrIsolation>,
    );
    await confirmSignOut();
    const sending = await screen.findByRole("button", {
      name: "正在送出 2 筆紀錄…",
    });
    expect(sending).toHaveAttribute("aria-disabled", "true");
    expect(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "取消",
      }),
    ).toBeEnabled();
    expect(mockRouterPush).not.toHaveBeenCalled();
    session.release();
    request.release();

    await waitFor(() =>
      expect(mockRouterPush).toHaveBeenCalledWith("/auth/sign-in"),
    );
    expect(writesWhenSignedOut.sort()).toEqual(["first:0", "second:1"]);
    expect(store.getState().pendingWrites.pending).toEqual([]);
  });

  it("keeps unsent records on the device when the recorder chooses to sign out anyway", async () => {
    const store = makeStore();
    store.dispatch(
      pendingWritesActions.enqueued({
        gameId: "first",
        setIndex: 0,
        userId: "user-1",
        entry: { ...lastRally, id: "unsent", at: "2026-01-01T10:00:00.000Z" },
      }),
    );
    const session = deferred();
    server.use(
      http.get("/api/auth/get-session", async () => {
        await session.promise;
        return HttpResponse.json(null);
      }),
    );
    render(
      <SwrIsolation>
        <Provider store={store}>
          <PendingWriteSender />
          <User />
        </Provider>
      </SwrIsolation>,
    );
    await confirmSignOut();
    await screen.findByRole("button", { name: "正在送出 1 筆紀錄…" });
    session.release();

    const remaining = await screen.findByRole("alertdialog", {
      name: "還有 1 筆紀錄沒有送出",
    });
    expect(within(remaining).getByRole("status")).toHaveTextContent(
      "還有 1 筆紀錄沒有送出",
    );
    expect(
      within(remaining).getByRole("button", { name: "再試一次" }),
    ).toHaveFocus();
    await userEvent.click(
      within(remaining).getByRole("button", { name: "仍要登出" }),
    );
    await waitFor(() =>
      expect(mockRouterPush).toHaveBeenCalledWith("/auth/sign-in"),
    );

    expect(store.getState().pendingWrites.pending).toMatchObject([
      {
        entry: { id: "unsent" },
        userId: "user-1",
        attempts: 0,
      },
    ]);
    expect(
      store.getState().pendingWrites.pending[0]?.lastError,
    ).toBeUndefined();
    expect(
      JSON.parse(localStorage.getItem("pending-writes")!).items,
    ).toMatchObject([{ entry: { id: "unsent" }, userId: "user-1" }]);
  });

  it.each([
    ["user-1", "team-1"],
    ["user-2", "team-3"],
  ])(
    "keeps both choices during sign-out and restores only the signed-in account's team (%s)",
    async (nextUserId, nextTeamId) => {
      seedActiveTeamPreference("user-1", "team-1");
      localStorageActiveTeamPreference.save({
        userId: "user-2",
        teamId: "team-3",
      });
      rememberRecorder("user-1");
      answerTeamRequests({
        joinedTeamIds: ["team-2", "team-1"],
        teams: [createTeam({ id: "team-1" }), createTeam({ id: "team-2" })],
      });
      const signOut = deferred();
      const signingOut = deferred();
      server.use(
        http.post("/api/auth/sign-out", async () => {
          signingOut.release();
          await signOut.promise;
          return HttpResponse.json({ success: true });
        }),
      );
      const { unmount } = render(
        <SwrIsolation>
          <UserMenu />
          <ActiveTeam />
        </SwrIsolation>,
      );
      await waitFor(() =>
        expect(screen.getByLabelText("active team")).toHaveTextContent(
          "team-1",
        ),
      );

      await confirmSignOut();
      await signingOut.promise;
      expect(screen.getByLabelText("active team")).toHaveTextContent("team-1");
      signOut.release();

      await waitFor(() =>
        expect(mockRouterPush).toHaveBeenCalledWith("/auth/sign-in"),
      );
      expect(screen.getByLabelText("active team")).toBeEmptyDOMElement();
      expect(recalledRecorder()).toBeUndefined();
      expect(storedActiveTeamPreference("user-1")?.teamId).toBe("team-1");
      expect(storedActiveTeamPreference("user-2")?.teamId).toBe("team-3");
      unmount();
      await startSignIn();

      const session = deferred();
      const { arrived } = answerTeamRequests({
        user: createUser({ id: nextUserId }),
        teams: [createTeam({ id: nextTeamId }), createTeam({ id: "team-2" })],
        joinedTeamIds: ["team-2", nextTeamId],
        gates: { user: session.promise },
      });
      render(
        <SwrIsolation>
          <ActiveTeam />
        </SwrIsolation>,
      );
      await waitFor(() => expect(arrived).toContain("/api/users"));
      expect(arrived).toEqual(["/api/users"]);
      expect(screen.getByLabelText("active team")).toBeEmptyDOMElement();

      session.release();
      await waitFor(() =>
        expect(screen.getByLabelText("active team")).toHaveTextContent(
          nextTeamId,
        ),
      );
      expect(
        arrived
          .filter((path) => path.startsWith("/api/teams/"))
          .every(
            (path) =>
              path === `/api/teams/${nextTeamId}` ||
              path === `/api/teams/${nextTeamId}/players`,
          ),
      ).toBe(true);
    },
  );
});
