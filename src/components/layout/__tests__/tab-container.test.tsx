import { ErrorPage } from "@/components/custom/error/error-page";
import { DocumentTitle } from "@/components/layout/document-title";
import { TabContainer } from "@/components/layout/tab-container";
import { WINDOW_TITLES } from "@/lib/page-title-table";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { createTeam } from "@test/support/fixtures/entities";
import { answerTeamRequests } from "@test/support/msw/team-handlers";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import {
  seedActiveTeamPreference,
  storedActiveTeamPreference,
} from "@test/support/storage/active-team-preference";

const mockReplace = jest.fn();
let mockPathname = "/home";
jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: jest.fn(), replace: mockReplace }),
}));

describe("TabContainer team tab root", () => {
  beforeEach(() => {
    localStorage.clear();
    mockReplace.mockClear();
    mockPathname = "/home";
  });

  it("S3: opens the team the full resolution picked after the preferred team was refused", async () => {
    seedActiveTeamPreference("user-1", "team-gone");
    answerTeamRequests({
      teams: [createTeam({ id: "team-2" })],
    });
    const user = userEvent.setup();
    render(
      <SwrIsolation>
        <TabContainer
          home="home"
          team="team"
          notifications="notifications"
          user="user"
        />
      </SwrIsolation>,
    );
    await waitFor(() =>
      expect(storedActiveTeamPreference()).toMatchObject({ teamId: "team-2" }),
    );

    await user.click(screen.getByRole("button", { name: "球隊" }));

    expect(mockReplace).toHaveBeenCalledWith("/team/team-2", {
      scroll: false,
    });
  });
});

const windowAddresses = Object.keys(WINDOW_TITLES).map((pattern) =>
  pattern.replace("[teamId]", "team-2").replace("[playerId]", "player-1"),
);

describe("TabContainer remembers pages, not windows", () => {
  beforeEach(() => {
    localStorage.clear();
    mockReplace.mockClear();
  });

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

  it.each(windowAddresses)(
    "shows the team's own page after %s is closed with no team page visited",
    async (windowAddress) => {
      await openAndCloseWindow([], windowAddress);

      expect(mockReplace).toHaveBeenCalledWith("/team/team-2", {
        scroll: false,
      });
    },
  );

  it.each(windowAddresses)(
    "shows the last team page after %s is closed",
    async (windowAddress) => {
      await openAndCloseWindow(
        ["/team/team-2/players/player-1"],
        windowAddress,
      );

      expect(mockReplace).toHaveBeenCalledWith(
        "/team/team-2/players/player-1",
        { scroll: false },
      );
    },
  );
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
