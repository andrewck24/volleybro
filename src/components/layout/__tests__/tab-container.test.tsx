import { ErrorPage } from "@/components/custom/error/error-page";
import { DocumentTitle } from "@/components/layout/document-title";
import { ForgetTabPages } from "@/components/layout/forget-tab-pages";
import { TabContainer } from "@/components/layout/tab-container";
import { forgetTabPages } from "@/components/layout/tab-pages";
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

beforeEach(forgetTabPages);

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

describe("TabContainer pages after a visit outside the tabs", () => {
  const player = "/team/team-1/players/player-1";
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
  const leaveFromHome = () => {
    mockReplace.mockClear();
    answerTeamRequests({ teams: [createTeam({ id: "team-1" })] });
    mockPathname = player;
    const view = render(tree());
    mockPathname = "/home";
    view.rerender(tree());
    view.unmount();
  };

  it("returns another tab to its page", async () => {
    leaveFromHome();
    render(tree());

    await userEvent.click(screen.getByRole("button", { name: "球隊" }));

    expect(mockReplace).toHaveBeenCalledWith(player, { scroll: false });
  });

  it("forgets the pages at the sign-in page", async () => {
    leaveFromHome();
    render(<ForgetTabPages />);
    render(tree());

    await userEvent.click(screen.getByRole("button", { name: "球隊" }));

    expect(mockReplace).not.toHaveBeenCalledWith(player, { scroll: false });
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

    await waitFor(() =>
      expect(storedActiveTeamPreference()).toMatchObject({ teamId: "team-1" }),
    );

    await userEvent.click(screen.getByRole("button", { name: "球隊" }));
    expect(mockReplace).toHaveBeenCalledWith("/team/team-1", {
      scroll: false,
    });
    open(team);

    expect(teamArea().scrollTop).toBe(0);
  });
});

describe("TabContainer keyboard focus", () => {
  const area = (tab: string) => screen.getByTestId(`tab-scroll-${tab}`);
  const tree = (home: React.ReactNode = "home") => (
    <SwrIsolation>
      <input aria-label="outside" />
      <TabContainer
        home={home}
        team="team"
        notifications="notifications"
        user="user"
      />
    </SwrIsolation>
  );
  const open = (path: string, home?: React.ReactNode) => {
    mockPathname = path;
    return tree(home);
  };

  beforeEach(() => {
    mockReplace.mockClear();
    answerTeamRequests({ teams: [createTeam({ id: "team-1" })] });
  });

  it("focuses the shown scroll area on the first load and after a switch", () => {
    const { rerender } = render(open("/home"));
    expect(area("home")).toHaveFocus();

    rerender(open("/user"));
    expect(area("user")).toHaveFocus();
  });

  it("leaves the focus on a field in use", () => {
    const { rerender } = render(open("/home"));
    screen.getByRole("textbox", { name: "outside" }).focus();

    rerender(open("/user"));

    expect(screen.getByRole("textbox", { name: "outside" })).toHaveFocus();
  });

  it("leaves the focus in an open window", () => {
    const dialog = (
      <div role="dialog">
        <nav>
          <button type="button">in window</button>
        </nav>
      </div>
    );
    const { rerender } = render(
      <>
        {dialog}
        {open("/home")}
      </>,
    );
    screen.getByRole("button", { name: "in window" }).focus();

    rerender(
      <>
        {dialog}
        {open("/user")}
      </>,
    );

    expect(screen.getByRole("button", { name: "in window" })).toHaveFocus();
  });

  it("moves the focus out of a tab that is no longer shown", () => {
    const home = <input aria-label="in home" />;
    const { rerender } = render(open("/home", home));
    screen.getByRole("textbox", { name: "in home" }).focus();

    rerender(open("/user", home));

    expect(area("user")).toHaveFocus();
  });

  it("gives the focus back when the shown tab is pressed at its root", async () => {
    render(open("/home"));
    area("home").scrollTo = vi.fn();

    await userEvent.click(screen.getByRole("button", { name: "首頁" }));

    expect(area("home")).toHaveFocus();
  });
});
