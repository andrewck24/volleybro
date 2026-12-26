import Home from "@/components/home";
import { TabContainer } from "@/components/layout/tab-container";
import Menu from "@/components/user/menu";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import GameEntryPage from "@/app/game/[gameId]/sets/[setIndex]/entry/page";
import Game from "@/components/game";
import GameOverview from "@/components/game/overview";
import SetsOverview from "@/components/game/sets";
import { GameHistory } from "@/components/home/game-history";
import { SWRProvider } from "@/components/layout/swr-provider";
import Team from "@/components/team";
import { EditTeamWorkspace } from "@/components/team/form";
import TeamInfo from "@/components/team/info";
import Lineup from "@/components/team/lineup";
import { EditForm } from "@/components/team/players/edit-form";
import { PlayerInfo } from "@/components/team/players/info";
import { PlayersList } from "@/components/team/players/list";
import { TeamEntry } from "@/components/team/team-entry";
import { Toaster } from "@/components/ui/toaster";
import { InlineReadErrorVisibility } from "@/components/custom/error/read-error-context";
import { PlayerRole } from "@/entities/player";
import { Position } from "@/entities/team";
import { apiClient } from "@/lib/api/api-client";
import type { LineupView } from "@/lib/features/team/types";
import { makeStore } from "@/lib/redux/store";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createGame,
  createPlayer,
  createTeam,
  createUser,
} from "@test/support/fixtures/entities";
import { deferred } from "@test/support/gates";
import { server } from "@test/support/msw/server";
import { RefreshAll, refreshAll } from "@test/support/react/refresh-all";
import { anyToast, dismissToast } from "@test/support/react/toasts";
import { answerSignedInUser } from "@test/support/msw/user";
import { seedActiveTeamPreference } from "@test/support/storage/active-team-preference";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { http, HttpResponse } from "msw";
import useSWR from "swr";
import { Provider } from "react-redux";

let mockPathname = "/team";
vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const gameId = "game-1";
const teamId = "team-1";
const playerId = "player-1";

const retryableError = () =>
  HttpResponse.json(
    { code: "UNEXPECTED", reason: "UNHANDLED_ERROR" },
    { status: 500 },
  );

const missing = () =>
  HttpResponse.json(
    { code: "NOT_FOUND", reason: "RESOURCE_NOT_FOUND" },
    { status: 404 },
  );

const refused = () =>
  HttpResponse.json(
    { code: "AUTHORIZATION", reason: "NOT_TEAM_MEMBER" },
    { status: 403 },
  );

const recording = (setIndex: number) => (
  <PendingWritesOwner>
    <Game gameId={gameId} setIndex={setIndex} />
  </PendingWritesOwner>
);

type Case = [name: string, page: () => React.ReactNode, path: string];

const pages: [...Case, loaded: RegExp][] = [
  ["game recording", () => recording(0), "/api/games/game-1", /逐球紀錄/],
  [
    "game overview",
    () => <GameOverview gameId={gameId} />,
    "/api/games/game-1",
    /賽事總覽/,
  ],
  [
    "sets",
    () => (
      <PendingWritesOwner>
        <SetsOverview gameId={gameId} />
      </PendingWritesOwner>
    ),
    "/api/games/game-1",
    /各局紀錄/,
  ],
  [
    "team",
    () => <Team teamId={teamId} tab="players" />,
    "/api/teams/team-1",
    /Alice/,
  ],
  [
    "team lineup",
    () => <Lineup teamId={teamId} />,
    "/api/teams/team-1/players",
    /替補名單/,
  ],
  [
    "team edit",
    () => <EditTeamWorkspace teamId={teamId} />,
    "/api/teams/team-1",
    /隊伍名稱/,
  ],
  [
    "player info",
    () => <PlayerInfo teamId={teamId} playerId={playerId} />,
    "/api/players/player-1",
    /Alice/,
  ],
  [
    "player edit",
    () => <EditForm teamId={teamId} playerId={playerId} />,
    "/api/players/player-1",
    /基本資訊/,
  ],
];

const RefusedRead = ({ path }: { path: string }) => {
  const { error } = useSWR(path, null);
  return error ? <p>讀取已被拒絕</p> : null;
};

const emptyLineup: LineupView = {
  options: { liberoReplaceMode: 0, liberoReplacePosition: Position.NONE },
  starting: Array.from({ length: 6 }, () => ({
    id: null,
    position: Position.NONE,
  })),
  liberos: [],
  substitutes: [],
};

const answerEveryRead = () => {
  answerSignedInUser();
  server.use(
    http.get("/api/users", () => HttpResponse.json(createUser())),
    http.get("/api/users/:userId/players", () => HttpResponse.json([])),
    http.get("/api/teams/team-1", () =>
      HttpResponse.json(createTeam({ lineups: [emptyLineup] })),
    ),
    http.get("/api/teams/team-1/players", () =>
      HttpResponse.json([createPlayer({ name: "Alice" })]),
    ),
    http.get("/api/players/player-1", () =>
      HttpResponse.json(createPlayer({ name: "Alice" })),
    ),
    http.get("/api/games/game-1", () => HttpResponse.json(createGame())),
  );
};

const renderPage = (page: React.ReactNode) => {
  const store = makeStore();
  const cache = new Map();
  const pageTree = (content: React.ReactNode) => (
    <Provider store={store}>
      <SwrIsolation cache={cache}>
        <SWRProvider>
          {content}
          <RefreshAll />
          <Toaster />
        </SWRProvider>
      </SwrIsolation>
    </Provider>
  );
  return { ...render(pageTree(page)), pageTree };
};

const toastTitles = () =>
  screen.queryAllByText("哎呀，發球掛網！", {
    selector: '[data-slot="ToastTitle"]',
  });

describe("page read failures", () => {
  beforeEach(() => {
    mockPathname = "/team";
    localStorage.clear();
  });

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

  describe.each(pages)("%s", (_page, page, path, loaded) => {
    it("shows a server error once, with a retry that works", async () => {
      answerEveryRead();
      server.use(http.get(path, retryableError));
      renderPage(page());

      expect(
        await screen.findByRole("heading", { name: "伺服器暫時無法回應" }),
      ).toBeVisible();
      expect(screen.queryByText("哎呀，發球掛網！")).not.toBeInTheDocument();

      answerEveryRead();
      await userEvent.click(screen.getByRole("button", { name: "再試一次" }));
      expect(await screen.findByText(loaded)).toBeVisible();
    });

    it("tells a lost connection apart", async () => {
      answerEveryRead();
      server.use(http.get(path, () => HttpResponse.error()));
      renderPage(page());

      expect(
        await screen.findByRole("heading", { name: "無法連線到伺服器" }),
      ).toBeVisible();
      expect(screen.getByRole("button", { name: "再試一次" })).toBeVisible();
    });

    it.each([
      ["missing", missing],
      ["refused", refused],
    ])("offers no retry when the data is %s", async (_reason, answer) => {
      answerEveryRead();
      server.use(http.get(path, answer));
      renderPage(page());

      expect(
        await screen.findByRole("heading", { name: "找不到這筆資料" }),
      ).toBeVisible();
      expect(screen.getByRole("link", { name: "回到首頁" })).toBeVisible();
      expect(
        screen.queryByRole("button", { name: "再試一次" }),
      ).not.toBeInTheDocument();
    });

    it("keeps loaded data and reports repeated failures once, until the data is gone", async () => {
      answerEveryRead();
      renderPage(page());
      await screen.findByText(loaded);

      server.use(http.get(path, retryableError));
      await refreshAll();
      await waitFor(() => expect(toastTitles()).toHaveLength(1));
      await dismissToast();
      await refreshAll();
      expect(anyToast()).toHaveLength(0);
      expect(screen.getByText(loaded)).toBeVisible();

      server.use(http.get(path, missing));
      await refreshAll();
      expect(
        await screen.findByRole("heading", { name: "找不到這筆資料" }),
      ).toBeVisible();
    });
  });

  it.each<[string, () => React.ReactNode]>([
    ["team", () => <Team teamId={teamId} tab="players" />],
    ["player info", () => <PlayerInfo teamId={teamId} playerId={playerId} />],
    ["player edit", () => <EditForm teamId={teamId} playerId={playerId} />],
  ])(
    "raises no toast beside the %s page of another team",
    async (_page, page) => {
      answerSignedInUser();
      server.use(
        http.get("/api/teams/team-1", refused),
        http.get("/api/teams/team-1/players", refused),
        http.get("/api/players/player-1", refused),
      );
      renderPage(page());

      expect(
        await screen.findByRole("heading", { name: "找不到這筆資料" }),
      ).toBeVisible();
      await waitFor(() => expect(screen.getAllByRole("alert")).toHaveLength(1));
      expect(screen.queryByText("沒有這支隊伍的權限")).not.toBeInTheDocument();
    },
  );

  describe("beside an error page", () => {
    const otherPath = "/api/elsewhere";
    const OtherRead = () => {
      const { error } = useSWR(otherPath, (url: string) => apiClient(url), {
        shouldRetryOnError: false,
      });
      return error ? <p>另一個讀取失敗</p> : null;
    };
    const renderBoth = () =>
      renderPage(
        <>
          <PlayerInfo teamId={teamId} playerId={playerId} />
          <OtherRead />
        </>,
      );

    it.each([
      ["first", "/api/players/player-1"],
      ["last", otherPath],
    ])(
      "raises no toast for another read of the same kind when the page fails %s",
      async (_order, held) => {
        const response = deferred();
        answerEveryRead();
        server.use(
          ...["/api/players/player-1", otherPath].map((path) =>
            http.get(path, async () => {
              if (path === held) await response.promise;
              return retryableError();
            }),
          ),
        );
        renderBoth();
        if (held === otherPath)
          await screen.findByRole("heading", { name: "伺服器暫時無法回應" });
        else await waitFor(() => expect(anyToast()).toHaveLength(1));

        response.release();

        await screen.findByText("另一個讀取失敗");
        await screen.findByRole("heading", { name: "伺服器暫時無法回應" });
        await waitFor(() => expect(anyToast()).toHaveLength(0));
      },
    );

    it.each<[string, () => React.ReactNode, string]>([
      [
        "lineup",
        () => <Lineup teamId={teamId} isDialog />,
        "/api/teams/team-1",
      ],
      [
        "player edit",
        () => <EditForm teamId={teamId} playerId={playerId} isDialog />,
        "/api/players/player-1",
      ],
    ])(
      "raises no toast for another missing read while the %s dialog says it cannot be found",
      async (_dialog, dialog, path) => {
        const response = deferred();
        answerEveryRead();
        server.use(
          http.get(path, missing),
          http.get(otherPath, async () => {
            await response.promise;
            return missing();
          }),
        );
        renderPage(
          <>
            {dialog()}
            <OtherRead />
          </>,
        );
        await screen.findByRole("heading", { name: /^找不到/ });

        response.release();

        await screen.findByText("另一個讀取失敗");
        expect(anyToast()).toHaveLength(0);
      },
    );

    it("reports a read again once the page that carried it is gone", async () => {
      answerEveryRead();
      server.use(
        http.get("/api/players/player-1", retryableError),
        http.get(otherPath, retryableError),
      );
      const { rerender, pageTree } = renderPage(<OtherRead />);
      await waitFor(() => expect(anyToast()).toHaveLength(1));
      rerender(
        pageTree(
          <>
            <OtherRead />
            <PlayerInfo teamId={teamId} playerId={playerId} />
          </>,
        ),
      );
      await waitFor(() => expect(anyToast()).toHaveLength(0));

      rerender(pageTree(<OtherRead />));
      await refreshAll();

      await waitFor(() => expect(anyToast()).toHaveLength(1));
    });

    it("reports a read beside an error page that a hidden tab holds", async () => {
      answerEveryRead();
      server.use(
        http.get("/api/players/player-1", retryableError),
        http.get(otherPath, retryableError),
      );
      renderPage(
        <>
          <InlineReadErrorVisibility.Provider value={false}>
            <PlayerInfo teamId={teamId} playerId={playerId} />
          </InlineReadErrorVisibility.Provider>
          <OtherRead />
        </>,
      );

      await screen.findByText("另一個讀取失敗");
      await waitFor(() => expect(anyToast()).toHaveLength(1));
    });

    it("still reports another read that failed differently", async () => {
      answerEveryRead();
      server.use(
        http.get("/api/players/player-1", missing),
        http.get(otherPath, retryableError),
      );
      renderBoth();

      await screen.findByRole("heading", { name: "找不到這筆資料" });
      await screen.findByText("另一個讀取失敗");
      await waitFor(() => expect(anyToast()).toHaveLength(1));
    });
  });

  it("shows the error page when the entry to the team tab cannot read the user", async () => {
    server.use(http.get("/api/users", retryableError));
    renderPage(<TeamEntry />);

    expect(
      await screen.findByRole("heading", { name: "伺服器暫時無法回應" }),
    ).toBeVisible();
    expect(screen.queryByText("哎呀，發球掛網！")).not.toBeInTheDocument();
  });

  it.each(["/api/users", "/api/users/:userId/players"])(
    "keeps the guide for a user without a team when %s fails to refresh",
    async (path) => {
      answerEveryRead();
      renderPage(<TeamEntry />);
      await screen.findByText("歡迎使用 VolleyBro !");

      server.use(http.get(path, retryableError));
      await refreshAll();

      await waitFor(() => expect(toastTitles()).toHaveLength(1));
      expect(screen.getByText("歡迎使用 VolleyBro !")).toBeVisible();
    },
  );

  it.each<[name: string, path: string, page: () => React.ReactNode]>([
    [
      "player info",
      "/api/teams/team-1",
      () => <PlayerInfo teamId={teamId} playerId={playerId} />,
    ],
    [
      "player edit",
      "/api/teams/team-1",
      () => <EditForm teamId={teamId} playerId={playerId} />,
    ],
    [
      "player edit",
      "/api/teams/team-1/players",
      () => <EditForm teamId={teamId} playerId={playerId} />,
    ],
  ])(
    "holds the toast while the %s page waits for its player and %s is refused",
    async (_page, path, page) => {
      const playerResponse = deferred();
      answerEveryRead();
      server.use(
        http.get(path, refused),
        http.get("/api/players/player-1", async () => {
          await playerResponse.promise;
          return refused();
        }),
      );
      renderPage(
        <>
          {page()}
          <RefusedRead path={path} />
        </>,
      );

      await screen.findByText("讀取已被拒絕");
      expect(anyToast()).toHaveLength(0);
      playerResponse.release();
      expect(
        await screen.findByRole("heading", { name: "找不到這筆資料" }),
      ).toBeVisible();
      expect(anyToast()).toHaveLength(0);
    },
  );

  it("reports a refused team read once the player has loaded", async () => {
    const playerResponse = deferred();
    answerEveryRead();
    server.use(
      http.get("/api/teams/team-1", refused),
      http.get("/api/players/player-1", async () => {
        await playerResponse.promise;
        return HttpResponse.json(createPlayer({ name: "Alice" }));
      }),
    );
    renderPage(
      <>
        <PlayerInfo teamId={teamId} playerId={playerId} />
        <RefusedRead path="/api/teams/team-1" />
      </>,
    );
    await screen.findByText("讀取已被拒絕");
    expect(anyToast()).toHaveLength(0);

    playerResponse.release();

    expect(await screen.findByText("Alice")).toBeVisible();
    await waitFor(() => expect(anyToast()).toHaveLength(1));
  });

  it.each<[string, () => React.ReactNode, ownerPlayerId: string, string]>([
    [
      "player info",
      () => <PlayerInfo teamId={teamId} playerId={playerId} />,
      playerId,
      "擁有者",
    ],
    [
      "player edit",
      () => <EditForm teamId={teamId} playerId={playerId} />,
      "player-admin",
      "移轉所有權給此球員",
    ],
  ])(
    "reads the team and roster again when the %s page is retried",
    async (_page, page, ownerPlayerId, shownAfterRetry) => {
      answerEveryRead();
      server.use(
        http.get("/api/teams/team-1", retryableError),
        http.get("/api/teams/team-1/players", retryableError),
        http.get("/api/players/player-1", retryableError),
      );
      renderPage(page());
      await screen.findByRole("heading", { name: "伺服器暫時無法回應" });

      answerEveryRead();
      server.use(
        http.get("/api/teams/team-1", () =>
          HttpResponse.json(createTeam({ ownerPlayerId })),
        ),
        http.get("/api/teams/team-1/players", () =>
          HttpResponse.json([
            createPlayer({ id: "player-admin", role: PlayerRole.ADMIN }),
            createPlayer({ name: "Alice" }),
          ]),
        ),
      );
      await userEvent.click(screen.getByRole("button", { name: "再試一次" }));

      expect(await screen.findByText(shownAfterRetry)).toBeVisible();
    },
  );

  it.each<[string, () => React.ReactNode]>([
    ["player info", () => <PlayerInfo teamId={teamId} playerId={playerId} />],
    ["player edit", () => <EditForm teamId={teamId} playerId={playerId} />],
  ])(
    "raises no toast when a retry of the %s page brings the player back before the team",
    async (_page, page) => {
      answerEveryRead();
      const paths = [
        "/api/teams/team-1",
        "/api/teams/team-1/players",
        "/api/players/player-1",
      ];
      server.use(...paths.map((path) => http.get(path, retryableError)));
      renderPage(page());
      await screen.findByRole("heading", { name: "伺服器暫時無法回應" });

      const teamResponse = deferred();
      answerEveryRead();
      server.use(
        http.get("/api/teams/team-1", async () => {
          await teamResponse.promise;
          return HttpResponse.json(createTeam({ ownerPlayerId: playerId }));
        }),
      );
      await userEvent.click(screen.getByRole("button", { name: "再試一次" }));
      expect(await screen.findByText(/Alice|基本資訊/)).toBeVisible();

      expect(anyToast()).toHaveLength(0);
      teamResponse.release();
    },
  );

  it.each<[string, () => React.ReactNode]>([
    ["player info", () => <PlayerInfo teamId={teamId} playerId={playerId} />],
    ["player edit", () => <EditForm teamId={teamId} playerId={playerId} />],
  ])(
    "reports a team read of the signed-in account that fails again after recovering on the %s page",
    async (_page, page) => {
      seedActiveTeamPreference("user-1", teamId);
      answerEveryRead();
      renderPage(page());
      await screen.findByText(/Alice|基本資訊/);
      server.use(http.get("/api/teams/team-1", retryableError));
      await refreshAll();
      await waitFor(() => expect(toastTitles()).toHaveLength(1));
      await dismissToast();
      answerEveryRead();
      await refreshAll();

      server.use(http.get("/api/teams/team-1", retryableError));
      await refreshAll();

      await waitFor(() => expect(toastTitles()).toHaveLength(1));
    },
  );

  it.each(["0x0", "0e1", " 0", "-0"])(
    "says that the set %j cannot be found",
    async (setIndex) => {
      answerEveryRead();
      renderPage(
        <PendingWritesOwner>
          {await GameEntryPage({
            params: Promise.resolve({ gameId, setIndex }),
          })}
        </PendingWritesOwner>,
      );

      expect(
        await screen.findByRole("heading", { name: "找不到這筆資料" }),
      ).toBeVisible();
    },
  );

  it("says that a set the match does not have cannot be found", async () => {
    answerEveryRead();
    renderPage(recording(createGame().sets.length));

    expect(
      await screen.findByRole("heading", { name: "找不到這筆資料" }),
    ).toBeVisible();
  });

  it.each<Case>([
    [
      "Home game history",
      () => (
        <GameHistory teamId={teamId} isLoading={false} refreshError={null} />
      ),
      "/api/games",
    ],
    [
      "team info",
      () => <TeamInfo teamId={teamId} onEdit={vi.fn()} />,
      "/api/teams/team-1",
    ],
    [
      "players list",
      () => <PlayersList teamId={teamId} />,
      "/api/teams/team-1/players",
    ],
    [
      "lineup dialog",
      () => <Lineup teamId={teamId} isDialog />,
      "/api/teams/team-1/players",
    ],
    [
      "player edit dialog",
      () => <EditForm teamId={teamId} playerId={playerId} isDialog />,
      "/api/players/player-1",
    ],
  ])("shows the failure once, inline, in %s", async (_page, page, path) => {
    answerEveryRead();
    server.use(http.get(path, retryableError));

    renderPage(page());

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "再試一次" })).toBeVisible();
      expect(screen.getAllByText("哎呀，發球掛網！")).toHaveLength(1);
      expect(
        screen.queryByRole("heading", { level: 1 }),
      ).not.toBeInTheDocument();
    });
  });

  it.each(["/api/teams/team-1", "/api/teams/team-1/players"])(
    "replaces the lineup dialog, without a retry, when %s is refused on refresh",
    async (path) => {
      answerEveryRead();
      renderPage(<Lineup teamId={teamId} isDialog />);
      await screen.findByText(/替補名單/);

      server.use(http.get(path, refused));
      await refreshAll();

      expect(
        await screen.findByRole("heading", { name: "找不到這筆資料" }),
      ).toBeVisible();
      expect(
        screen.queryByRole("button", { name: "再試一次" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("link")).not.toBeInTheDocument();
      expect(anyToast()).toHaveLength(0);
    },
  );

  it("keeps a missing player inline in the edit dialog", async () => {
    answerEveryRead();
    server.use(http.get("/api/players/player-1", missing));
    renderPage(<EditForm teamId={teamId} playerId={playerId} isDialog />);

    expect(
      await screen.findByRole("heading", { name: "找不到這筆資料" }),
    ).toBeVisible();
    expect(
      screen.getByText("資料可能已經刪除，或你沒有查看權限。"),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "再試一次" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(anyToast()).toHaveLength(0);
  });
});
