import { Invitations } from "@/components/user/invitations";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { createTeam, createUser } from "@test/support/fixtures/entities";
import { answerTeamRequests } from "@test/support/msw/team-handlers";
import { server } from "@test/support/msw/server";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";

const TEAM_ID = "507f1f77bcf86cd799439011";
const mockPush = vi.fn();
const mockReplace = vi.fn();
let mockPathname = "/user/invitations";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

const Tree = () => (
  <SwrIsolation>
    <Invitations />
  </SwrIsolation>
);

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  mockPathname = "/user/invitations";
  answerTeamRequests({ user: createUser({ id: "user-1" }), teams: [] });
});

const openWindow = async () => {
  await userEvent.click(screen.getByRole("button", { name: "建立隊伍" }));
  return screen.findByRole("dialog", { name: "建立球隊" });
};

describe("建立球隊 opened from 邀請", () => {
  it("opens and closes without going anywhere", async () => {
    render(<Tree />);

    const dialog = await openWindow();
    await userEvent.click(screen.getByRole("button", { name: "關閉" }));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("asks before a changed form is discarded", async () => {
    render(<Tree />);
    const dialog = await openWindow();
    await userEvent.type(
      screen.getByPlaceholderText("日本國家男子排球隊"),
      "My Team",
    );

    await userEvent.click(screen.getByRole("button", { name: "關閉" }));
    expect(
      screen.getByRole("alertdialog", { name: "放棄變更？" }),
    ).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "放棄變更" }));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await openWindow();
    expect(screen.getByPlaceholderText("日本國家男子排球隊")).toHaveValue("");
  });

  it("does not stay over the new team's page after saving", async () => {
    server.use(
      http.post("/api/teams", () =>
        HttpResponse.json(createTeam({ id: TEAM_ID, name: "My Team" })),
      ),
    );
    render(<Tree />);
    const dialog = await openWindow();
    await userEvent.type(
      screen.getByPlaceholderText("日本國家男子排球隊"),
      "My Team",
    );

    await userEvent.click(screen.getByRole("button", { name: /建立隊伍$/ }));

    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith(`/team/${TEAM_ID}?tab=about`),
    );
    expect(mockReplace).not.toHaveBeenCalled();
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it("closes when its page is left, asks nothing and stays closed on return", async () => {
    const { rerender } = render(<Tree />);
    const dialog = await openWindow();
    await userEvent.type(
      screen.getByPlaceholderText("日本國家男子排球隊"),
      "My Team",
    );
    await userEvent.click(screen.getByRole("button", { name: "關閉" }));

    mockPathname = "/user";
    rerender(<Tree />);
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    mockPathname = "/user/invitations";
    rerender(<Tree />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await openWindow();
    expect(screen.getByPlaceholderText("日本國家男子排球隊")).toHaveValue(
      "My Team",
    );
  });

  it("is closed when the browser brings the page back from its history cache", async () => {
    render(<Tree />);
    const dialog = await openWindow();

    fireEvent(window, new PageTransitionEvent("pageshow", { persisted: true }));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });
});
