import { Invitations } from "@/components/user/invitations/index";
import { PlayerStatus } from "@/entities/player";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@test/support/msw/server";
import {
  storedActiveTeamPreference,
  storedPreferenceOf,
} from "@test/support/storage/active-team-preference";
import { deferred } from "@test/support/gates";

const LONG_TEAM_NAME = "臺北市大安區週末排球聯盟跨校混合排球交流代表隊";

const invited = [
  {
    id: "player-1",
    teamId: "team-1",
    teamName: LONG_TEAM_NAME,
    status: PlayerStatus.INVITED,
  },
  {
    id: "player-2",
    teamId: "team-2",
    teamName: "Team team-2",
    status: PlayerStatus.INVITED,
  },
];

function renderInvitations() {
  server.use(
    http.get("/api/users", () => HttpResponse.json({ id: "user-1" })),
    http.get("/api/users/user-1/players", () => HttpResponse.json(invited)),
  );
  render(
    <SwrIsolation>
      <Invitations />
    </SwrIsolation>,
  );
}

function holdInvitationResponse(playerId: string) {
  const requests: { body: unknown }[] = [];
  const { promise, release } = deferred();
  server.use(
    http.patch(`/api/players/${playerId}/invitations`, async ({ request }) => {
      requests.push({ body: await request.json() });
      await promise;
      return HttpResponse.json({});
    }),
  );
  return { release, requests };
}

describe("Invitations processingId state", () => {
  it("shows the team name of each invitation", async () => {
    renderInvitations();

    expect(await screen.findByText(LONG_TEAM_NAME)).toBeInTheDocument();
    expect(screen.getByText("Team team-2")).toBeInTheDocument();
  });

  it("lets a keyboard user read the full team name before responding", async () => {
    const user = userEvent.setup();
    renderInvitations();

    const trigger = await screen.findByRole("button", {
      name: `查看完整隊名：${LONG_TEAM_NAME}`,
    });
    await user.tab();
    expect(trigger).toHaveFocus();
    await user.keyboard("{Enter}");

    const dialog = screen.getByRole("dialog", { name: "完整隊名" });
    expect(within(dialog).getByText(LONG_TEAM_NAME)).toBeVisible();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("does not render a link covering the invitation row", async () => {
    renderInvitations();
    await screen.findByText(LONG_TEAM_NAME);

    expect(
      screen.queryByRole("link", { name: "前往隊伍" }),
    ).not.toBeInTheDocument();
  });

  it("disables all buttons while one invitation is processing and re-enables them after", async () => {
    const { release, requests } = holdInvitationResponse("player-1");

    const user = userEvent.setup();
    renderInvitations();

    const acceptButtons = await screen.findAllByRole("button", {
      name: /接受邀請/,
    });
    const rejectButtons = screen.getAllByRole("button", { name: /拒絕邀請/ });

    await user.click(acceptButtons[0]!);

    expect(acceptButtons[0]).toBeDisabled();
    expect(rejectButtons[0]).toBeDisabled();
    expect(acceptButtons[1]).toBeDisabled();
    expect(rejectButtons[1]).toBeDisabled();
    expect(requests).toEqual([{ body: { action: "accept" } }]);

    release();
    await waitFor(() => expect(acceptButtons[0]).toBeEnabled());
    expect(acceptButtons[1]).toBeEnabled();
  });

  it("marks only the clicked invitation's buttons as loading while processing", async () => {
    const { release } = holdInvitationResponse("player-1");

    const user = userEvent.setup();
    renderInvitations();

    const acceptButtons = await screen.findAllByRole("button", {
      name: /接受邀請/,
    });
    await user.click(acceptButtons[0]!);

    expect(acceptButtons[0]).toHaveAttribute("aria-busy", "true");
    expect(acceptButtons[1]).not.toHaveAttribute("aria-busy");

    release();
    await waitFor(() =>
      expect(acceptButtons[0]).not.toHaveAttribute("aria-busy"),
    );
  });
});

describe("Invitations acceptance", () => {
  beforeEach(() => localStorage.clear());

  it("S7: accepting an invitation stores the joined team as the preference", async () => {
    server.use(
      http.patch("/api/players/player-2/invitations", () =>
        HttpResponse.json({}),
      ),
    );
    const user = userEvent.setup();
    renderInvitations();

    const acceptButtons = await screen.findAllByRole("button", {
      name: /接受邀請/,
    });
    await user.click(acceptButtons[1]!);

    await waitFor(() =>
      expect(storedActiveTeamPreference()).toEqual(
        storedPreferenceOf("user-1", "team-2"),
      ),
    );
  });
});
