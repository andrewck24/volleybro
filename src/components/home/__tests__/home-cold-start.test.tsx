import Home from "@/components/home";
import { teamReadKey } from "@/hooks/use-data";
import { SWRProvider } from "@/components/layout/swr-provider";
import { Toaster } from "@/components/ui/toaster";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

import { http, HttpResponse } from "msw";
import { unstable_serialize, type Cache } from "swr";

import { createTeam, createUser } from "@test/support/fixtures/entities";
import { deferred } from "@test/support/gates";
import { answerTeamRequests } from "@test/support/msw/team-handlers";
import { server } from "@test/support/msw/server";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { seedActiveTeamPreference } from "@test/support/storage/active-team-preference";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const renderHome = (cache?: Cache) =>
  render(
    <SwrIsolation cache={cache}>
      <SWRProvider>
        <Home />
        <Toaster />
      </SWRProvider>
    </SwrIsolation>,
  );

describe("Home on a cold start with an active team preference", () => {
  beforeEach(() => localStorage.clear());

  it("S3 (Home): a refused preferred team shows no error and no request is made for its games", async () => {
    seedActiveTeamPreference("user-1", "team-gone");
    const { arrived, answered } = answerTeamRequests({
      teams: [createTeam({ id: "team-2" })],
    });

    renderHome();

    await waitFor(() => expect(arrived).toContain("/api/games?ti=team-2"));
    expect(answered).toContain("/api/teams/team-gone");
    expect(arrived).not.toContain("/api/games?ti=team-gone");
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
  });

  it("S4 (Home): another user who belongs to the preferred team is not shown its games before the user answers", async () => {
    seedActiveTeamPreference("user-A", "team-A");
    const user = deferred();
    const { arrived, answered } = answerTeamRequests({
      user: createUser({ id: "user-B" }),
      joinedTeamIds: ["team-B", "team-A"],
      teams: [createTeam({ id: "team-A" }), createTeam({ id: "team-B" })],
      gates: { user: user.promise },
    });

    renderHome();
    await waitFor(() => expect(answered).toContain("/api/teams/team-A"));
    expect(arrived).not.toContain("/api/games?ti=team-A");

    user.release();

    await waitFor(() => expect(arrived).toContain("/api/games?ti=team-B"));
    expect(arrived).not.toContain("/api/games?ti=team-A");
  });
});

const serverError = () =>
  HttpResponse.json(
    { code: "UNEXPECTED", reason: "UNHANDLED_ERROR" },
    { status: 500 },
  );

const settleToasts = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));

const serverErrorTitles = () =>
  screen
    .queryAllByRole("alert")
    .filter((alert) => within(alert).queryByText("哎呀，發球掛網！"));

describe("Home team discovery", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, "", "/home");
  });
  afterEach(() => {
    window.history.pushState({}, "", "/");
  });

  it.each(["/api/users", "/api/users/user-1/players"])(
    "retries %s before deciding the user has no team, showing the error once",
    async (path) => {
      let isReachable = false;
      answerTeamRequests({ user: createUser({ id: "user-1" }), teams: [] });
      server.use(
        http.get(path, () =>
          isReachable
            ? HttpResponse.json(
                path === "/api/users" ? createUser({ id: "user-1" }) : [],
              )
            : serverError(),
        ),
      );

      renderHome();

      const retry = await screen.findByRole("button", { name: "再試一次" });
      await settleToasts();
      expect(serverErrorTitles()).toHaveLength(1);

      fireEvent.click(retry);
      await settleToasts();
      expect(serverErrorTitles()).toHaveLength(1);
      expect(
        screen.queryByText("歡迎使用 VolleyBro !"),
      ).not.toBeInTheDocument();

      isReachable = true;
      fireEvent.click(retry);

      expect(
        await screen.findByText("歡迎使用 VolleyBro !"),
      ).toBeInTheDocument();
    },
  );

  it("shows a preferred team failure once when there is no team to fall back on", async () => {
    seedActiveTeamPreference("user-1", "team-1");
    answerTeamRequests({ user: createUser({ id: "user-1" }), teams: [] });
    server.use(http.get("/api/teams/team-1", serverError));

    renderHome();

    await screen.findByRole("button", { name: "再試一次" });
    await settleToasts();
    expect(serverErrorTitles()).toHaveLength(1);
  });

  it.each([
    ["/api/users/user-1/players", "/api/teams/team-1"],
    ["/api/teams/team-1", "/api/users/user-1/players"],
  ])(
    "toasts a failure of %s once %s gives Home a team",
    async (failing, late) => {
      seedActiveTeamPreference("user-1", "team-1");
      const held = deferred();
      const { arrived } = answerTeamRequests({
        user: createUser({ id: "user-1" }),
        teams: [createTeam({ id: "team-1" })],
      });
      server.use(
        http.get(failing, serverError),
        http.get(late, async () => {
          await held.promise;
        }),
      );

      renderHome();
      await screen.findByRole("button", { name: "再試一次" });
      await settleToasts();
      expect(serverErrorTitles()).toHaveLength(1);
      held.release();

      await waitFor(() => expect(arrived).toContain("/api/games?ti=team-1"));
      await settleToasts();
      expect(serverErrorTitles()).toHaveLength(1);
      expect(
        screen.queryByRole("button", { name: "再試一次" }),
      ).not.toBeInTheDocument();
    },
  );

  it("toasts a failed refresh of a preferred team that is already loaded", async () => {
    seedActiveTeamPreference("user-1", "team-1");
    const team = createTeam({ id: "team-1" });
    answerTeamRequests({ user: createUser({ id: "user-1" }), teams: [team] });
    server.use(http.get("/api/teams/team-1", serverError));
    renderHome(
      new Map([
        [unstable_serialize(teamReadKey("team-1", "user-1")), { data: team }],
      ]),
    );
    await settleToasts();
    expect(serverErrorTitles()).toHaveLength(0);

    fireEvent(window, new Event("online"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "哎呀，發球掛網！",
    );
    expect(serverErrorTitles()).toHaveLength(1);
  });

  it("keeps the failure inline regardless of the current URL", async () => {
    window.history.pushState({}, "", "/user");
    server.use(http.get("/api/users", serverError));

    renderHome();
    await screen.findByRole("button", { name: "再試一次" });
    await settleToasts();

    expect(serverErrorTitles()).toHaveLength(1);
  });
});
