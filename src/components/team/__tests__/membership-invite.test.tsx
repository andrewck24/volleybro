import { MembershipSection } from "@/components/team/players/membership-section";
import { Toaster } from "@/components/ui/toaster";
import { usePlayer } from "@/hooks/use-data";
import { PlayerRole, PlayerStatus } from "@/entities/player";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@test/support/msw/server";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn() }),
}));

it("searches for an invitee in the current team", async () => {
  server.use(
    http.get("/api/users", ({ request }) => {
      const params = new URL(request.url).searchParams;
      return params.get("teamId") === "team-1" &&
        params.get("email") === "alice@example.com"
        ? HttpResponse.json({ id: "user-1", name: "Alice" })
        : new HttpResponse(null, { status: 403 });
    }),
  );
  render(
    <SwrIsolation>
      <MembershipSection
        teamId="team-1"
        isCurrentOwner={false}
        isSelf={false}
        player={{
          id: "player-1",
          name: "Player",
          teamId: "team-1",
          status: PlayerStatus.NONE,
          createdAt: new Date(),
          updatedAt: new Date(),
        }}
      />
    </SwrIsolation>,
  );
  await userEvent.type(screen.getByLabelText("電子郵件"), "alice@example.com");
  await userEvent.click(screen.getByRole("button", { name: "搜尋" }));
  expect(await screen.findByText("Alice")).toBeInTheDocument();
});

function LoadedMembership() {
  const { player } = usePlayer("player-1");
  return (
    player && (
      <MembershipSection
        teamId="team-1"
        isCurrentOwner={false}
        isSelf={false}
        player={player}
      />
    )
  );
}

it.each([
  {
    method: "post",
    initialStatus: PlayerStatus.NONE,
    currentStatus: PlayerStatus.INVITED,
    action: "發送邀請",
    currentAction: "取消邀請",
    reason: "ALREADY_INVITED",
    message: "已經邀請過了",
  },
  {
    method: "delete",
    initialStatus: PlayerStatus.INVITED,
    currentStatus: PlayerStatus.NONE,
    action: "取消邀請",
    currentAction: "發送邀請",
    reason: "NOT_INVITED",
    message: "這封邀請已失效",
  },
] as const)(
  "refreshes membership after a refused $method and shows the existing error",
  async ({
    method,
    initialStatus,
    currentStatus,
    action,
    currentAction,
    reason,
    message,
  }) => {
    let status: PlayerStatus = initialStatus;
    server.use(
      http.get("/api/users", () =>
        HttpResponse.json({ id: "user-1", name: "Alice" }),
      ),
      http.get("/api/players/player-1", () =>
        HttpResponse.json({
          id: "player-1",
          name: "Player",
          teamId: "team-1",
          status,
          ...(status === PlayerStatus.INVITED
            ? { email: "other@example.com", role: PlayerRole.MEMBER }
            : {}),
        }),
      ),
      http[method]("/api/players/player-1/memberships", () => {
        status = currentStatus;
        return HttpResponse.json({ code: "CONFLICT", reason }, { status: 409 });
      }),
    );
    render(
      <SwrIsolation>
        <LoadedMembership />
        <Toaster />
      </SwrIsolation>,
    );

    const previousAction = await screen.findByRole("button", { name: action });
    if (method === "post") {
      await userEvent.type(
        screen.getByLabelText("電子郵件"),
        "alice@example.com",
      );
      await userEvent.click(screen.getByRole("button", { name: "搜尋" }));
      await screen.findByText("Alice");
    }
    await userEvent.click(previousAction);

    expect(
      await screen.findByRole("alertdialog", { name: message }),
    ).toBeVisible();
    await waitFor(() => expect(previousAction).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: currentAction })).toBeVisible();
  },
);
