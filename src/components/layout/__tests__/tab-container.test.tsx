import { ErrorPage } from "@/components/custom/error/error-page";
import { DocumentTitle } from "@/components/layout/document-title";
import { TabContainer } from "@/components/layout/tab-container";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

describe("TabContainer scroll areas", () => {
  const team = "/team/aaaaaaaaaaaaaaaaaaaaaaaa";
  const player = `${team}/players/player-1`;
  const teamArea = () => screen.getByTestId("tab-scroll-team");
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

  const scrollTo = (area: HTMLElement, top: number) => {
    area.scrollTop = top;
    fireEvent.scroll(area);
  };

  const openTeamScrolledTo = (top: number) => {
    mockPathname = team;
    const view = render(tree());
    scrollTo(teamArea(), top);
    const open = (path: string) => {
      mockPathname = path;
      view.rerender(tree());
    };
    return { ...view, open };
  };

  beforeEach(() => {
    mockReplace.mockClear();
    answerTeamRequests({ teams: [createTeam({ id: "team-1" })] });
  });

  it("starts a newly opened page at the top and restores the page gone back to", () => {
    const { open } = openTeamScrolledTo(600);

    open(player);
    expect(teamArea().scrollTop).toBe(0);

    open(team);
    expect(teamArea().scrollTop).toBe(600);
  });

  it("restores the page after the tabs were left and mounted again", () => {
    openTeamScrolledTo(300).unmount();

    render(tree());

    expect(teamArea().scrollTop).toBe(300);
  });

  it("goes to the root and the top when the active tab is pressed", async () => {
    const { open } = openTeamScrolledTo(600);
    open(player);

    await userEvent.click(screen.getByRole("button", { name: "球隊" }));
    expect(mockReplace).toHaveBeenCalledWith(expect.any(String), {
      scroll: false,
    });
    open(team);

    expect(teamArea().scrollTop).toBe(0);
  });
});
