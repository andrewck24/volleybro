import Team from "@/components/team";
import { PlayerInfo } from "@/components/team/players/info";
import { PlayerRole } from "@/entities/player";
import { makeStore } from "@/lib/redux/store";
import {
  createPlayer,
  createTeam,
  createUser,
} from "@test/support/fixtures/entities";
import { server } from "@test/support/msw/server";
import { RefreshAll } from "@test/support/react/refresh-all";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Provider } from "react-redux";

const TEAM_ID = "507f1f77bcf86cd799439011";
const NEW_PLAYER_ID = "507f1f77bcf86cd799439013";
const mockPush = vi.fn();
const mockReplace = vi.fn();
let mockPathname = `/team/${TEAM_ID}`;

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

const player = createPlayer({
  teamId: TEAM_ID,
  name: "Alice",
  role: PlayerRole.ADMIN,
});
const team = createTeam({
  id: TEAM_ID,
  name: "Test Team",
  ownerPlayerId: player.id,
});

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  mockPathname = `/team/${TEAM_ID}`;
  server.use(
    http.get("/api/users", () =>
      HttpResponse.json(createUser({ id: player.userId })),
    ),
    http.get(`/api/teams/${TEAM_ID}`, () => HttpResponse.json(team)),
    http.get(`/api/teams/${TEAM_ID}/players`, () =>
      HttpResponse.json([player]),
    ),
    http.get(`/api/players/${player.id}`, () => HttpResponse.json(player)),
  );
});

const refuseTheTeam = () => {
  const refused = () =>
    HttpResponse.json(
      { code: "AUTHORIZATION", reason: "NOT_TEAM_MEMBER" },
      { status: 403 },
    );
  server.use(
    http.get(`/api/teams/${TEAM_ID}`, refused),
    http.get(`/api/teams/${TEAM_ID}/players`, refused),
    http.get(`/api/players/${player.id}`, refused),
  );
};

const tree = (page: React.ReactNode) => (
  <Provider store={makeStore()}>
    <SwrIsolation>
      {page}
      <RefreshAll />
    </SwrIsolation>
  </Provider>
);

const refreshUntilThePageSaysSo = async () => {
  fireEvent.click(screen.getByText("全部重新整理"));
  await screen.findAllByText("找不到這筆資料");
};

const openers = [
  ["編輯球隊", "about", /編輯隊伍資訊/],
  ["陣容設定", "players", /編輯陣容/],
  ["新增球員", "players", /新增成員/],
] as const;

describe("windows opened from the team page", () => {
  it.each(openers)(
    "opens and closes %s without going anywhere",
    async (title, tab, opener) => {
      render(tree(<Team teamId={TEAM_ID} tab={tab} />));

      await userEvent.click(
        await screen.findByRole("button", { name: opener }),
      );
      const dialog = await screen.findByRole("dialog", { name: title });
      await userEvent.click(screen.getByRole("button", { name: "關閉" }));

      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(mockPush).not.toHaveBeenCalled();
      expect(mockReplace).not.toHaveBeenCalled();
    },
  );

  it("keeps a window and what was typed when a refresh is refused", async () => {
    render(tree(<Team teamId={TEAM_ID} tab="players" />));
    await userEvent.click(
      await screen.findByRole("button", { name: /新增成員/ }),
    );
    await userEvent.type(screen.getByPlaceholderText("輸入姓名"), "Bob");
    refuseTheTeam();

    await refreshUntilThePageSaysSo();

    expect(screen.getByRole("dialog", { name: "新增球員" })).toBeVisible();
    expect(screen.getByPlaceholderText("輸入姓名")).toHaveValue("Bob");
  });

  it.each([
    ["編輯球隊", "about", /編輯隊伍資訊/, "隊伍簡稱"],
    ["新增球員", "players", /新增成員/, "姓名"],
  ])(
    "asks before a changed %s form is discarded",
    async (_title, tab, opener, label) => {
      render(tree(<Team teamId={TEAM_ID} tab={tab} />));
      await userEvent.click(
        await screen.findByRole("button", { name: opener }),
      );
      await userEvent.type(await screen.findByLabelText(label), "Bob");

      await userEvent.click(screen.getByRole("button", { name: "關閉" }));

      expect(
        screen.getByRole("alertdialog", { name: "放棄變更？" }),
      ).toBeVisible();
    },
  );

  it("goes to the new player's page with the window closed after saving", async () => {
    server.use(
      http.post(`/api/teams/${TEAM_ID}/players`, () =>
        HttpResponse.json(createPlayer({ id: NEW_PLAYER_ID, name: "Bob" })),
      ),
    );
    render(tree(<Team teamId={TEAM_ID} tab="players" />));
    await userEvent.click(
      await screen.findByRole("button", { name: /新增成員/ }),
    );
    const dialog = screen.getByRole("dialog", { name: "新增球員" });
    await userEvent.type(screen.getByPlaceholderText("輸入姓名"), "Bob");

    await userEvent.click(screen.getByRole("button", { name: /新增球員$/ }));

    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith(
        `/team/${TEAM_ID}/players/${NEW_PLAYER_ID}`,
      ),
    );
    expect(mockReplace).not.toHaveBeenCalled();
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });
});

describe("編輯球員 opened from the player page", () => {
  const openWindow = async () => {
    mockPathname = `/team/${TEAM_ID}/players/${player.id}`;
    render(tree(<PlayerInfo teamId={TEAM_ID} playerId={player.id} />));
    await userEvent.click(
      await screen.findByRole("button", { name: /編輯球員/ }),
    );
    return screen.findByRole("dialog", { name: "編輯球員" });
  };

  it("asks before a changed form is discarded, then closes in place", async () => {
    const dialog = await openWindow();
    await userEvent.type(await screen.findByDisplayValue("Alice"), " draft");

    await userEvent.click(screen.getByRole("button", { name: "關閉" }));
    await userEvent.click(screen.getByRole("button", { name: "放棄變更" }));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("closes over the same page after saving", async () => {
    server.use(
      http.patch(`/api/players/${player.id}`, () => HttpResponse.json(player)),
    );
    const dialog = await openWindow();

    await userEvent.click(screen.getByRole("button", { name: /儲存變更/ }));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("stays when a refresh of the page is refused", async () => {
    await openWindow();
    const name = await screen.findByDisplayValue("Alice");
    await userEvent.type(name, " draft");
    refuseTheTeam();

    await refreshUntilThePageSaysSo();

    expect(screen.getByRole("dialog", { name: "編輯球員" })).toBeVisible();
  });
});
