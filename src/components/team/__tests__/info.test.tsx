import TeamInfo from "@/components/team/info";
import { PlayerRole, PlayerStatus } from "@/entities/player";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "@test/support/msw/server";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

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
          {
            id: "invitee",
            name: "Invitee",
            teamId: "team-1",
            userId: "user-invited",
            role: PlayerRole.ADMIN,
            status: PlayerStatus.INVITED,
            createdAt: new Date("2025-01-01"),
            updatedAt: new Date("2025-01-01"),
          },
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
