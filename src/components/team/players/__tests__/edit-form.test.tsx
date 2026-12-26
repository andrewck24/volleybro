import { EditForm } from "@/components/team/players/edit-form";
import { teamReadKey } from "@/hooks/use-data";
import { unstable_serialize } from "swr";
import { Toaster } from "@/components/ui/toaster";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import { PlayerRole, PlayerStatus } from "@/entities/player";
import {
  createInvitedPlayer,
  createPlayer,
  createUnlinkedPlayer,
} from "@test/support/fixtures/entities";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@test/support/msw/server";

const mockPush = vi.fn();
const mockReplace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

const TEAM_ID = "507f1f77bcf86cd799439011";
const PLAYER_ID = "507f1f77bcf86cd799439012";

const player = {
  id: PLAYER_ID,
  name: "Alice",
  teamId: TEAM_ID,
  userId: "alice-user",
  role: PlayerRole.MEMBER,
  status: PlayerStatus.JOINED,
  createdAt: new Date("2025-01-01"),
  updatedAt: new Date("2025-01-01"),
};

beforeEach(() => {
  vi.clearAllMocks();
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
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("calls onSuccess and does not push when onSuccess is provided", async () => {
    const onSuccess = vi.fn();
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
    [
      "the owner",
      createPlayer({ id: "me", role: PlayerRole.ADMIN }),
      "me",
      ["變更角色", "刪除球員", "移轉所有權給此球員"],
    ],
    [
      "an admin who is not the owner",
      createPlayer({ id: "me", role: PlayerRole.ADMIN }),
      "someone-else",
      ["變更角色", "刪除球員"],
    ],
    [
      "a regular member",
      createPlayer({ id: "me", role: PlayerRole.MEMBER }),
      "someone-else",
      [],
    ],
    [
      "an invited admin",
      createInvitedPlayer({
        id: "me",
        userId: "user-1",
        role: PlayerRole.ADMIN,
      }),
      "someone-else",
      [],
    ],
    [
      "a user with no player on the team",
      createUnlinkedPlayer({ id: "me" }),
      "someone-else",
      [],
    ],
  ])(
    "shows %s only the controls they may use on a joined member",
    async (_actor, me, ownerPlayerId, controls) => {
      const user = { id: "user-1" };
      const team = { id: TEAM_ID, ownerPlayerId };
      const players = [me, player];
      server.use(
        http.get("/api/users", () => HttpResponse.json(user)),
        http.get(`/api/teams/${TEAM_ID}`, () => HttpResponse.json(team)),
        http.get(`/api/teams/${TEAM_ID}/players`, () =>
          HttpResponse.json(players),
        ),
      );
      const cache = new Map<string, { data: unknown }>([
        ["/api/users", { data: { user, signInMarker: null } }],
        [unstable_serialize(teamReadKey(TEAM_ID, user.id)), { data: team }],
        [`/api/teams/${TEAM_ID}/players`, { data: players }],
      ]);

      render(
        <SwrIsolation cache={cache}>
          <EditForm teamId={TEAM_ID} playerId={PLAYER_ID} />
        </SwrIsolation>,
      );
      await screen.findByDisplayValue("Alice");

      expect(
        ["變更角色", "刪除球員", "移轉所有權給此球員"].filter((name) =>
          screen.queryByRole("button", { name }),
        ),
      ).toEqual(controls);
    },
  );
});
