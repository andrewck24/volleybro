import { EditForm } from "@/components/team/players/edit-form";
import { Toaster } from "@/components/ui/toaster";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import { PlayerRole, PlayerStatus } from "@/entities/player";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@test/support/msw/server";
import { RevalidateTeamPlayers } from "@test/support/react/revalidate-team-players";

const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

const TEAM_ID = "507f1f77bcf86cd799439011";
const PLAYER_ID = "507f1f77bcf86cd799439012";

const player = {
  id: PLAYER_ID,
  name: "Alice",
  teamId: TEAM_ID,
  role: PlayerRole.MEMBER,
  status: PlayerStatus.JOINED,
  createdAt: new Date("2025-01-01"),
  updatedAt: new Date("2025-01-01"),
};

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  server.use(
    http.get(`/api/players/${PLAYER_ID}`, () => HttpResponse.json(player)),
    http.get(`/api/teams/${TEAM_ID}/players`, () =>
      HttpResponse.json([player]),
    ),
    http.get("/api/users", () => HttpResponse.json({ id: "someone-else" })),
    http.patch(`/api/players/${PLAYER_ID}`, () =>
      HttpResponse.json({ ...player, name: "Alicia" }),
    ),
  );
});

async function setup(onSuccess?: () => void) {
  render(
    <SwrIsolation>
      <EditForm teamId={TEAM_ID} playerId={PLAYER_ID} onSuccess={onSuccess} />
      <Toaster />
    </SwrIsolation>,
  );
  const nameField = await screen.findByDisplayValue("Alice");
  await userEvent.clear(nameField);
  await userEvent.type(nameField, "Alicia");
  await userEvent.click(screen.getByRole("button", { name: /儲存變更/ }));
}

describe("EditForm", () => {
  it("shows a failed submit once, in the form, and raises no toast", async () => {
    server.use(
      http.patch(`/api/players/${PLAYER_ID}`, () =>
        HttpResponse.json(
          { code: "UNEXPECTED", reason: "UNHANDLED_ERROR" },
          { status: 500 },
        ),
      ),
    );
    await setup();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(ERROR_MESSAGES.SERVER_ERROR.title);
    expect(alert).toHaveTextContent(ERROR_MESSAGES.SERVER_ERROR.description);
    expect(
      screen.getAllByText(ERROR_MESSAGES.SERVER_ERROR.description),
    ).toHaveLength(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("calls onSuccess and does not push when onSuccess is provided", async () => {
    const onSuccess = jest.fn();
    await setup(onSuccess);

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("replaces with the player's page when onSuccess is not provided", async () => {
    await setup();

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith(
        `/team/${TEAM_ID}/players/${PLAYER_ID}`,
      ),
    );
  });

  it.each([
    [PlayerRole.ADMIN, true],
    [PlayerRole.MEMBER, false],
  ] as const)(
    "shows management controls to an owner with role %s only when that role can manage the team",
    async (role, canManageMembership) => {
      const ME_ID = "507f1f77bcf86cd799439013";
      const target = { ...player, role: PlayerRole.ADMIN };
      const me = {
        ...player,
        id: ME_ID,
        name: "Me",
        role,
        userId: "me-user",
      };
      server.use(
        http.get(`/api/players/${PLAYER_ID}`, () => HttpResponse.json(target)),
        http.get(`/api/teams/${TEAM_ID}`, () =>
          HttpResponse.json({ id: TEAM_ID, ownerPlayerId: ME_ID }),
        ),
        http.get(`/api/teams/${TEAM_ID}/players`, () =>
          HttpResponse.json([me, target]),
        ),
        http.get("/api/users", () => HttpResponse.json({ id: "me-user" })),
      );

      render(
        <SwrIsolation>
          <EditForm teamId={TEAM_ID} playerId={PLAYER_ID} />
        </SwrIsolation>,
      );

      const transferButton = await screen.findByRole("button", {
        name: /移轉所有權給此球員/,
      });
      expect(transferButton).toBeEnabled();
      const deleteButton = screen.queryByRole("button", { name: /刪除球員/ });
      const changeRoleButton = screen.queryByRole("button", {
        name: "變更角色",
      });
      if (canManageMembership) {
        expect(deleteButton).toBeInTheDocument();
        expect(changeRoleButton).toBeInTheDocument();
      } else {
        expect(deleteButton).not.toBeInTheDocument();
        expect(changeRoleButton).not.toBeInTheDocument();
      }
    },
  );

  it("does not show ownership transfer for the owner's own player", async () => {
    const owner = {
      ...player,
      id: PLAYER_ID,
      name: "Me",
      role: PlayerRole.ADMIN,
      userId: "me-user",
    };
    server.use(
      http.get(`/api/players/${PLAYER_ID}`, () => HttpResponse.json(owner)),
      http.get(`/api/teams/${TEAM_ID}`, () =>
        HttpResponse.json({ id: TEAM_ID, ownerPlayerId: PLAYER_ID }),
      ),
      http.get(`/api/teams/${TEAM_ID}/players`, () =>
        HttpResponse.json([owner]),
      ),
      http.get("/api/users", () => HttpResponse.json({ id: "me-user" })),
    );

    render(
      <SwrIsolation>
        <EditForm teamId={TEAM_ID} playerId={PLAYER_ID} />
      </SwrIsolation>,
    );

    expect(await screen.findByText("擁有者")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /移轉所有權給此球員/ }),
    ).not.toBeInTheDocument();
  });

  it("keeps owner transfer available but removes management controls after the owner becomes a member", async () => {
    let role = PlayerRole.ADMIN;
    const ME_ID = "507f1f77bcf86cd799439013";
    const target = { ...player, role: PlayerRole.ADMIN };
    const me = {
      ...player,
      id: ME_ID,
      name: "Me",
      role,
      userId: "me-user",
    };
    server.use(
      http.get(`/api/teams/${TEAM_ID}`, () =>
        HttpResponse.json({ id: TEAM_ID, ownerPlayerId: ME_ID }),
      ),
      http.get(`/api/teams/${TEAM_ID}/players`, () =>
        HttpResponse.json([{ ...me, role }, target]),
      ),
      http.get("/api/users", () => HttpResponse.json({ id: "me-user" })),
      http.get(`/api/players/${PLAYER_ID}`, () => HttpResponse.json(target)),
    );

    const user = userEvent.setup();
    render(
      <SwrIsolation>
        <EditForm teamId={TEAM_ID} playerId={PLAYER_ID} />
        <RevalidateTeamPlayers teamId={TEAM_ID} />
      </SwrIsolation>,
    );

    await screen.findByRole("button", { name: /刪除球員/ });
    role = PlayerRole.MEMBER;
    await user.click(screen.getByRole("button", { name: "Refresh roster" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: /刪除球員/ }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", { name: /移轉所有權給此球員/ }),
    ).toBeEnabled();
    expect(
      screen.queryByRole("button", { name: "變更角色" }),
    ).not.toBeInTheDocument();
  });
});
