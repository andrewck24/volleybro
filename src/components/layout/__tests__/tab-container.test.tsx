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

describe("TabContainer remembered pages", () => {
  it("returns a tab to the page last shown in it", async () => {
    mockReplace.mockClear();
    mockPathname = "/team/team-1/players/player-1";
    answerTeamRequests({ teams: [createTeam({ id: "team-1" })] });
    const tree = () => (
      <SwrIsolation>
        <TabContainer
          home="home"
          team="team"
          notifications="notifications"
          user="user"
        />
      </SwrIsolation>
    );
    const { rerender } = render(tree());
    mockPathname = "/home";
    rerender(tree());

    await userEvent.click(screen.getByRole("button", { name: "球隊" }));

    expect(mockReplace).toHaveBeenCalledWith("/team/team-1/players/player-1", {
      scroll: false,
    });
  });
});

describe("TabContainer document title", () => {
  it("titles /team with a shown tab's error", () => {
    mockPathname = "/team";
    answerTeamRequests({ teams: [] });
    render(
      <SwrIsolation>
        <DocumentTitle />
        <TabContainer
          home="home"
          team={<ErrorPage state="pageNotFound" />}
          notifications="notifications"
          user="user"
        />
      </SwrIsolation>,
    );

    expect(document.title).toBe("找不到這個頁面 | VolleyBro");
  });
});
