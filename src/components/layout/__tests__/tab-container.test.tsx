import { ErrorPage } from "@/components/custom/error/error-page";
import { DocumentTitle } from "@/components/layout/document-title";
import { TabContainer } from "@/components/layout/tab-container";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { createTeam } from "@test/support/fixtures/entities";
import { answerTeamRequests } from "@test/support/msw/team-handlers";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import {
  seedActiveTeamPreference,
  storedActiveTeamPreference,
} from "@test/support/storage/active-team-preference";

const mockReplace = vi.fn();
let mockPathname = "/home";
vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: vi.fn(), replace: mockReplace }),
}));

const tabs = () => (
  <SwrIsolation>
    <TabContainer
      home="home"
      team="team"
      notifications="notifications"
      user="user"
    />
  </SwrIsolation>
);

describe("TabContainer team tab root", () => {
  beforeEach(() => {
    localStorage.clear();
    mockReplace.mockClear();
    mockPathname = "/home";
  });

  it("opens the team the full resolution picked after the preferred team was refused", async () => {
    seedActiveTeamPreference("user-1", "team-gone");
    answerTeamRequests({
      teams: [createTeam({ id: "team-2" })],
    });
    const user = userEvent.setup();
    render(tabs());
    await waitFor(() =>
      expect(storedActiveTeamPreference()).toMatchObject({ teamId: "team-2" }),
    );

    await user.click(screen.getByRole("button", { name: "球隊" }));

    expect(mockReplace).toHaveBeenCalledWith("/team/team-2", {
      scroll: false,
    });
  });
});

describe("TabContainer remembers pages, not windows", () => {
  beforeEach(() => {
    localStorage.clear();
    mockReplace.mockClear();
  });

  async function openAndCloseWindow(visited: string[], windowAddress: string) {
    answerTeamRequests({ teams: [createTeam({ id: "team-2" })] });
    mockPathname = "/user";
    const { rerender } = render(tabs());
    await waitFor(() =>
      expect(storedActiveTeamPreference()).toMatchObject({ teamId: "team-2" }),
    );
    for (const address of [...visited, "/user", windowAddress, "/user"]) {
      mockPathname = address;
      rerender(tabs());
    }
    await userEvent.setup().click(screen.getByRole("button", { name: "球隊" }));
  }

  it("shows the team's own page after a window is closed with no team page visited", async () => {
    await openAndCloseWindow([], "/team/new");

    expect(mockReplace).toHaveBeenCalledWith("/team/team-2", {
      scroll: false,
    });
  });

  it("shows the last team page after a window is closed", async () => {
    await openAndCloseWindow(["/team/team-2/players/player-1"], "/team/new");

    expect(mockReplace).toHaveBeenCalledWith("/team/team-2/players/player-1", {
      scroll: false,
    });
  });

  it("forgets the last page of the selected tab as soon as it is pressed again", async () => {
    answerTeamRequests({ teams: [createTeam({ id: "team-2" })] });
    mockPathname = "/team/team-2/players/player-1";
    const user = userEvent.setup();
    const { rerender } = render(tabs());
    await waitFor(() =>
      expect(storedActiveTeamPreference()).toMatchObject({ teamId: "team-2" }),
    );

    await user.click(screen.getByRole("button", { name: "球隊" }));
    mockPathname = "/user";
    rerender(tabs());
    await user.click(screen.getByRole("button", { name: "球隊" }));

    expect(mockReplace).toHaveBeenLastCalledWith("/team/team-2", {
      scroll: false,
    });
  });

  it("keeps the selected tab and the shown page while a window is open", () => {
    answerTeamRequests({ teams: [] });
    mockPathname = "/user";
    const { rerender } = render(tabs());

    mockPathname = "/team/new";
    rerender(tabs());

    expect(screen.getByRole("button", { name: "設定" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByText("user")).toBeVisible();
    expect(screen.getByText("team")).not.toBeVisible();
  });
});

describe("TabContainer document title", () => {
  it.each([
    ["/team", "a shown tab's error", undefined, "找不到這個頁面 | VolleyBro"],
    [
      "/team/new",
      "a window over a failed tab",
      undefined,
      "建立球隊 | VolleyBro",
    ],
    [
      "/team/new",
      "an error inside the window",
      <ErrorPage key="window" state="dataNotFound" />,
      "找不到這筆資料 | VolleyBro",
    ],
  ])("titles %s with %s", (pathname, _case, modal, title) => {
    mockPathname = pathname;
    answerTeamRequests({ teams: [] });
    render(
      <SwrIsolation>
        <DocumentTitle />
        <TabContainer
          home="home"
          team={<ErrorPage state="pageNotFound" />}
          notifications="notifications"
          user="user"
          modal={modal}
        />
      </SwrIsolation>,
    );

    expect(document.title).toBe(title);
  });
});
