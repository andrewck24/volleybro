import { TabContainer } from "@/components/layout/tab-container";
import TeamInfo from "@/components/team/info";
import { TeamEntry } from "@/components/team/team-entry";
import { useActiveTeamId, useTeam } from "@/hooks/use-data";
import {
  createPlayer,
  createTeam,
  createUser,
} from "@test/support/fixtures/entities";
import { server } from "@test/support/msw/server";
import { deferred } from "@test/support/gates";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import {
  seedActiveTeamPreference,
  storedActiveTeamPreference,
} from "@test/support/storage/active-team-preference";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";

const mockRouter = { push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() };
let mockPathname = "/team";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => mockRouter,
}));

function ActiveTeam() {
  const { teamId } = useActiveTeamId();
  const { team } = useTeam(teamId ?? "");
  return <div aria-label="目前隊伍">{team?.name}</div>;
}

beforeEach(() => {
  localStorage.clear();
  mockPathname = "/team";
  vi.clearAllMocks();
});

it.each([true, false])(
  "離隊後顯示剩餘隊伍或歡迎指南（另一隊：%s）",
  async (hasOther) => {
    seedActiveTeamPreference("user-2", "team-3");
    seedActiveTeamPreference("user-1", "team-1");
    let left = false;
    const player = createPlayer();
    server.use(
      http.get("/api/users", () => HttpResponse.json(createUser())),
      http.get("/api/users/user-1/players", () =>
        HttpResponse.json([
          ...(!left ? [player] : []),
          ...(hasOther
            ? [createPlayer({ id: "player-2", teamId: "team-2" })]
            : []),
        ]),
      ),
      http.get("/api/teams/team-1", () =>
        left
          ? HttpResponse.json(
              { code: "AUTHORIZATION", reason: "NOT_A_MEMBER" },
              { status: 403 },
            )
          : HttpResponse.json(createTeam({ name: "原隊伍" })),
      ),
      http.get("/api/teams/team-2", () =>
        HttpResponse.json(createTeam({ id: "team-2", name: "另一隊" })),
      ),
      http.get("/api/teams/:teamId/players", () => HttpResponse.json([player])),
      http.patch("/api/players/player-1/invitations", () => {
        left = true;
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    render(
      <SwrIsolation>
        <ActiveTeam />
        <section aria-label="球隊頁">
          <TeamEntry />
        </section>
        <TeamInfo teamId="team-1" onEdit={() => {}} />
      </SwrIsolation>,
    );
    expect(
      await within(screen.getByLabelText("目前隊伍")).findByText("原隊伍"),
    ).toBeVisible();
    await user.click(await screen.findByRole("button", { name: "離開隊伍" }));
    await user.click(screen.getByRole("button", { name: "確認離開" }));
    if (hasOther) {
      expect(
        await within(screen.getByLabelText("目前隊伍")).findByText("另一隊"),
      ).toBeVisible();
    } else {
      expect(await screen.findByText("歡迎使用 VolleyBro !")).toBeVisible();
      expect(screen.getByLabelText("目前隊伍")).toBeEmptyDOMElement();
    }
    await waitFor(() =>
      expect(storedActiveTeamPreference("user-2")?.teamId).toBe("team-3"),
    );
  },
);

it.each([true, false])(
  "離隊後隊伍讀取失敗時不顯示原隊伍（另一隊：%s）",
  async (hasOther) => {
    seedActiveTeamPreference("user-1", "team-1");
    let left = false;
    const player = createPlayer();
    server.use(
      http.get("/api/users", () => HttpResponse.json(createUser())),
      http.get("/api/users/user-1/players", () =>
        left
          ? HttpResponse.json(
              { code: "UNEXPECTED", reason: "UNHANDLED_ERROR" },
              { status: 500 },
            )
          : HttpResponse.json([
              player,
              ...(hasOther
                ? [createPlayer({ id: "player-2", teamId: "team-2" })]
                : []),
            ]),
      ),
      http.get("/api/teams/team-1", () =>
        !left
          ? HttpResponse.json(createTeam({ name: "原隊伍" }))
          : HttpResponse.json(
              { code: "UNEXPECTED", reason: "UNHANDLED_ERROR" },
              { status: 500 },
            ),
      ),
      http.get("/api/teams/team-2", () =>
        HttpResponse.json(createTeam({ id: "team-2", name: "另一隊" })),
      ),
      http.get("/api/teams/:teamId/players", () => HttpResponse.json([player])),
      http.patch("/api/players/player-1/invitations", () => {
        left = true;
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    render(
      <SwrIsolation>
        <ActiveTeam />
        <section aria-label="球隊頁">
          <TeamEntry />
        </section>
        <TeamInfo teamId="team-1" onEdit={() => {}} />
      </SwrIsolation>,
    );
    expect(
      await within(screen.getByLabelText("目前隊伍")).findByText("原隊伍"),
    ).toBeVisible();
    await user.click(await screen.findByRole("button", { name: "離開隊伍" }));
    await user.click(screen.getByRole("button", { name: "確認離開" }));
    if (hasOther) {
      expect(
        await within(screen.getByLabelText("目前隊伍")).findByText("另一隊"),
      ).toBeVisible();
    } else {
      expect(await screen.findByText("歡迎使用 VolleyBro !")).toBeVisible();
      expect(screen.getByLabelText("目前隊伍")).toBeEmptyDOMElement();
    }
  },
);

it("離隊失敗時維持原隊伍", async () => {
  seedActiveTeamPreference("user-1", "team-1");
  const player = createPlayer();
  server.use(
    http.get("/api/users", () => HttpResponse.json(createUser())),
    http.get("/api/users/user-1/players", () =>
      HttpResponse.json([
        createPlayer({ id: "player-2", teamId: "team-2" }),
        player,
      ]),
    ),
    http.get("/api/teams/team-1", () =>
      HttpResponse.json(createTeam({ name: "原隊伍" })),
    ),
    http.get("/api/teams/team-2", () =>
      HttpResponse.json(createTeam({ id: "team-2", name: "另一隊" })),
    ),
    http.get("/api/teams/:teamId/players", () => HttpResponse.json([player])),
    http.patch("/api/players/player-1/invitations", () =>
      HttpResponse.json(
        { code: "AUTHORIZATION", reason: "OWNER_CANNOT_LEAVE" },
        { status: 403 },
      ),
    ),
  );
  const user = userEvent.setup();
  render(
    <SwrIsolation>
      <ActiveTeam />
      <TeamInfo teamId="team-1" onEdit={() => {}} />
    </SwrIsolation>,
  );
  expect(
    await within(screen.getByLabelText("目前隊伍")).findByText("原隊伍"),
  ).toBeVisible();
  await user.click(await screen.findByRole("button", { name: "離開隊伍" }));
  await user.click(screen.getByRole("button", { name: "確認離開" }));
  expect(
    await screen.findByText("請先把擁有權移轉給其他成員，再離開"),
  ).toBeVisible();
  expect(
    within(screen.getByLabelText("目前隊伍")).getByText("原隊伍"),
  ).toBeVisible();
  expect(storedActiveTeamPreference()?.teamId).toBe("team-1");
});

it("離隊前開始的舊會員讀取不會恢復原隊伍", async () => {
  seedActiveTeamPreference("user-1", "team-1");
  const gate = deferred();
  const started = deferred();
  const answered = deferred();
  let left = false;
  const player = createPlayer();
  server.use(
    http.get("/api/users", () => HttpResponse.json(createUser())),
    http.get("/api/users/user-1/players", async () => {
      if (!left) {
        started.release();
        await gate.promise;
        answered.release();
        return HttpResponse.json([player]);
      }
      return HttpResponse.json([]);
    }),
    http.get("/api/teams/team-1", () =>
      HttpResponse.json(createTeam({ name: "原隊伍" })),
    ),
    http.get("/api/teams/:teamId/players", () => HttpResponse.json([player])),
    http.patch("/api/players/player-1/invitations", () => {
      left = true;
      return HttpResponse.json({});
    }),
  );
  const user = userEvent.setup();
  render(
    <SwrIsolation>
      <ActiveTeam />
      <TeamEntry />
      <TeamInfo teamId="team-1" onEdit={() => {}} />
    </SwrIsolation>,
  );
  await started.promise;
  expect(
    await within(screen.getByLabelText("目前隊伍")).findByText("原隊伍"),
  ).toBeVisible();
  await user.click(await screen.findByRole("button", { name: "離開隊伍" }));
  await user.click(screen.getByRole("button", { name: "確認離開" }));
  expect(await screen.findByText("歡迎使用 VolleyBro !")).toBeVisible();
  await act(async () => {
    gate.release();
    await answered.promise;
  });
  await waitFor(() =>
    expect(screen.getByText("歡迎使用 VolleyBro !")).toBeVisible(),
  );
  expect(screen.getByLabelText("目前隊伍")).toBeEmptyDOMElement();
});

it.each([
  [true, "/team/team-1"],
  [false, "/team/team-1"],
  [true, "/team/team-1/players/player-1"],
  [false, "/team/team-1/players/player-1"],
])(
  "離隊後首次切換球隊分頁開啟剩餘隊伍或歡迎頁（另一隊：%s，路徑：%s）",
  async (hasOther, previousPath) => {
    seedActiveTeamPreference("user-1", "team-1");
    let left = false;
    const player = createPlayer();
    server.use(
      http.get("/api/users", () => HttpResponse.json(createUser())),
      http.get("/api/users/user-1/players", () =>
        HttpResponse.json([
          ...(!left ? [player] : []),
          ...(hasOther
            ? [createPlayer({ id: "player-2", teamId: "team-2" })]
            : []),
        ]),
      ),
      http.get("/api/teams/team-1", () =>
        HttpResponse.json(createTeam({ name: "原隊伍" })),
      ),
      http.get("/api/teams/team-2", () =>
        HttpResponse.json(createTeam({ id: "team-2", name: "另一隊" })),
      ),
      http.get("/api/teams/:teamId/players", () => HttpResponse.json([player])),
      http.patch("/api/players/player-1/invitations", () => {
        left = true;
        return HttpResponse.json({});
      }),
    );
    const tree = () => (
      <SwrIsolation>
        <TabContainer
          home="home"
          notifications="notifications"
          user="user"
          team={<TeamInfo teamId="team-1" onEdit={() => {}} />}
        />
      </SwrIsolation>
    );
    mockPathname = previousPath;
    const view = render(tree());
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "離開隊伍" }));
    await user.click(screen.getByRole("button", { name: "確認離開" }));
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/user/invitations"),
    );
    mockPathname = "/user/invitations";
    view.rerender(tree());
    mockRouter.replace.mockClear();
    await user.click(screen.getByRole("button", { name: "球隊" }));
    const destination = hasOther ? "/team/team-2" : "/team";
    expect(mockRouter.replace).toHaveBeenCalledWith(destination, {
      scroll: false,
    });
    mockPathname = destination;
    view.rerender(tree());
    mockRouter.replace.mockClear();
    await user.click(screen.getByRole("button", { name: "設定" }));
    expect(mockRouter.replace).toHaveBeenCalledWith("/user/invitations", {
      scroll: false,
    });
  },
);
