import TeamInfo from "@/components/team/info";
import { PlayerRole } from "@/entities/player";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import {
  createInvitedPlayer,
  createPlayer,
} from "@test/support/fixtures/entities";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@test/support/msw/server";
import { useSWRConfig } from "swr";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

function RefreshTeamPlayers() {
  const { mutate } = useSWRConfig();
  return (
    <button onClick={() => void mutate("/api/teams/team-1/players")}>
      Refresh roster
    </button>
  );
}

describe("TeamInfo", () => {
  it("does not show team controls to an invited admin before they join", async () => {
    server.use(
      http.get("/api/users", () => HttpResponse.json({ id: "user-invited" })),
      http.get("/api/teams/team-1", () =>
        HttpResponse.json({
          id: "team-1",
          name: "Team",
          ownerPlayerId: "owner",
        }),
      ),
      http.get("/api/teams/team-1/players", () =>
        HttpResponse.json([
          createInvitedPlayer({
            id: "invitee",
            name: "Invitee",
            teamId: "team-1",
            userId: "user-invited",
            role: PlayerRole.ADMIN,
          }),
        ]),
      ),
    );

    render(
      <SwrIsolation>
        <TeamInfo teamId="team-1" />
      </SwrIsolation>,
    );

    expect(await screen.findByText("Team")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /編輯隊伍資訊/ }),
    ).not.toBeInTheDocument();
  });

  it("removes team controls when an admin's role changes to member", async () => {
    let role = PlayerRole.ADMIN;
    const admin = createPlayer({
      id: "admin",
      name: "Admin",
      teamId: "team-1",
      userId: "user-1",
      role,
    });
    server.use(
      http.get("/api/users", () => HttpResponse.json({ id: "user-1" })),
      http.get("/api/teams/team-1", () =>
        HttpResponse.json({
          id: "team-1",
          name: "Team",
          ownerPlayerId: "owner",
        }),
      ),
      http.get("/api/teams/team-1/players", () =>
        HttpResponse.json([{ ...admin, role }]),
      ),
    );

    const user = userEvent.setup();
    render(
      <SwrIsolation>
        <TeamInfo teamId="team-1" />
        <RefreshTeamPlayers />
      </SwrIsolation>,
    );

    const editLink = await screen.findByRole("link", {
      name: /編輯隊伍資訊/,
    });
    role = PlayerRole.MEMBER;
    await user.click(screen.getByRole("button", { name: "Refresh roster" }));

    await waitFor(() => expect(editLink).not.toBeInTheDocument());
  });

  it("shows the error state instead of throwing when the team fails to load with 403", async () => {
    server.use(
      http.get("/api/users", () => HttpResponse.json({ id: "user-1" })),
      http.get("/api/teams/team-1", () =>
        HttpResponse.json(
          { code: "AUTHORIZATION", reason: "NOT_TEAM_MEMBER" },
          { status: 403 },
        ),
      ),
      http.get("/api/teams/team-1/players", () => HttpResponse.json([])),
    );

    render(
      <SwrIsolation>
        <TeamInfo teamId="team-1" />
      </SwrIsolation>,
    );

    expect(await screen.findByText("哎呀，發球掛網！")).toBeInTheDocument();
  });
});
