import { ErrorPage } from "@/components/custom/error/error-page";
import { DocumentTitle } from "@/components/layout/document-title";
import { TabContainer } from "@/components/layout/tab-container";
import { localStorageActiveTeamPreference } from "@/lib/features/team/active-team-preference-storage";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLayoutEffect } from "react";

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

describe("TabContainer scroll position", () => {
  let scrollY = 0;

  beforeEach(() => {
    scrollY = 0;
    vi.spyOn(window, "scrollY", "get").mockImplementation(() => scrollY);
    vi.spyOn(window, "scrollTo").mockImplementation((...[options]) => {
      scrollY = (options as ScrollToOptions).top ?? 0;
    });
    answerTeamRequests({ teams: [createTeam({ id: "team-1" })] });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, "startViewTransition");
  });

  const PageThatScrollsToTopAsItAppears = () => {
    useLayoutEffect(() => {
      scrollY = 0;
    }, []);
    return "page";
  };

  const tree = () => (
    <SwrIsolation>
      <TabContainer
        home="home"
        team={<PageThatScrollsToTopAsItAppears key={mockPathname} />}
        notifications="notifications"
        user="user"
      />
    </SwrIsolation>
  );

  it("reads the position of the page being left before the next page is in the DOM", () => {
    mockPathname = "/team/team-1";
    const { rerender } = render(tree());
    scrollY = 600;

    mockPathname = "/team/team-1/players/player-1";
    rerender(tree());
    mockPathname = "/team/team-1";
    rerender(tree());

    expect(window.scrollY).toBe(600);
  });

  it("keeps each tab's position when another tab is pressed before the switch finishes", async () => {
    Object.assign(document, {
      startViewTransition: (update: () => void) => {
        update();
        return { finished: new Promise<void>(() => {}) };
      },
    });
    const user = userEvent.setup();
    mockPathname = "/home";
    const { rerender } = render(tree());
    scrollY = 300;

    await user.click(screen.getByRole("button", { name: "球隊" }));
    await user.click(screen.getByRole("button", { name: "設定" }));
    mockPathname = "/user";
    rerender(tree());
    await user.click(screen.getByRole("button", { name: "首頁" }));

    expect(window.scrollY).toBe(300);
  });
});

describe("TabContainer unopened team tab", () => {
  it("opens the team switched to since the app was opened", async () => {
    localStorage.clear();
    mockReplace.mockClear();
    mockPathname = "/home";
    seedActiveTeamPreference("user-1", "team-1");
    answerTeamRequests({
      teams: [createTeam({ id: "team-1" }), createTeam({ id: "team-2" })],
    });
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
      expect(storedActiveTeamPreference()).toMatchObject({ teamId: "team-1" }),
    );
    await act(() =>
      localStorageActiveTeamPreference.save({
        userId: "user-1",
        teamId: "team-2",
      }),
    );

    await userEvent.click(screen.getByRole("button", { name: "球隊" }));

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith("/team/team-2", {
        scroll: false,
      }),
    );
  });
});

describe("TabContainer remembered pages after a second press", () => {
  it("opens the tab's root once the tab has been pressed again", async () => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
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
    const user = userEvent.setup();
    const { rerender } = render(tree());
    await waitFor(() =>
      expect(storedActiveTeamPreference()).toMatchObject({ teamId: "team-1" }),
    );

    await user.click(screen.getByRole("button", { name: "球隊" }));
    mockPathname = "/user";
    rerender(tree());
    await user.click(screen.getByRole("button", { name: "球隊" }));

    expect(mockReplace).toHaveBeenLastCalledWith("/team/team-1", {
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
