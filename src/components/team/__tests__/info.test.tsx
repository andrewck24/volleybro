import TeamInfo from "@/components/team/info";
import { PlayerRole } from "@/entities/player";
import {
  createInvitedPlayer,
  createPlayer,
} from "@test/support/fixtures/entities";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "@test/support/msw/server";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe("TeamInfo", () => {
  it.each([
    ["a joined admin", createPlayer({ role: PlayerRole.ADMIN }), true],
    ["a joined member", createPlayer({ role: PlayerRole.MEMBER }), false],
    [
      "an invited admin",
      createInvitedPlayer({ userId: "user-1", role: PlayerRole.ADMIN }),
      false,
    ],
  ])(
    "decides whether to offer team editing to %s",
    async (_actor, me, canEdit) => {
      server.use(
        http.get("/api/users", () => HttpResponse.json({ id: "user-1" })),
        http.get("/api/teams/team-1", () =>
          HttpResponse.json({
            id: "team-1",
            name: "Team",
            ownerPlayerId: "owner",
          }),
        ),
        http.get("/api/teams/team-1/players", () => HttpResponse.json([me])),
      );

      render(
        <SwrIsolation>
          <TeamInfo teamId="team-1" onEdit={vi.fn()} />
        </SwrIsolation>,
      );

      await screen.findByText("Team");
      expect(
        screen.queryAllByRole("button", { name: /編輯隊伍資訊/ }),
      ).toHaveLength(canEdit ? 1 : 0);
    },
  );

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
        <TeamInfo teamId="team-1" onEdit={vi.fn()} />
      </SwrIsolation>,
    );

    expect(await screen.findByText("哎呀，發球掛網！")).toBeInTheDocument();
  });
});
