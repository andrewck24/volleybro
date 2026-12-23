import { MembershipSection } from "@/components/team/players/membership-section";
import { PlayerRole, PlayerStatus } from "@/entities/player";
import type { PlayerView } from "@/lib/features/team/types";
import { useTeam } from "@/hooks/use-data";
import { deferred } from "@test/support/gates";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@test/support/msw/server";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

const basePlayer = {
  id: "player-1",
  name: "Alice",
  teamId: "team-1",
  role: PlayerRole.MEMBER,
  status: PlayerStatus.JOINED,
  createdAt: new Date("2025-01-01"),
  updatedAt: new Date("2025-01-01"),
};

function renderSection(props: {
  player?: PlayerView;
  ownerPlayerId?: string;
  isCurrentOwner: boolean;
  isSelf: boolean;
}) {
  render(
    <SwrIsolation>
      <MembershipSection
        player={props.player ?? basePlayer}
        teamId="team-1"
        ownerPlayerId={props.ownerPlayerId}
        isCurrentOwner={props.isCurrentOwner}
        isSelf={props.isSelf}
      />
    </SwrIsolation>,
  );
}

function holdResponse(method: "delete" | "post", path: string): () => void {
  const { promise, release } = deferred();
  server.use(
    http[method](path, async () => {
      await promise;
      return HttpResponse.json({});
    }),
  );
  return release;
}

describe("MembershipSection — remove loading state", () => {
  it("shows loading and disables confirm button while removing", async () => {
    const release = holdResponse("delete", "/api/players/player-1");

    const user = userEvent.setup();
    renderSection({ isCurrentOwner: false, isSelf: false });

    await user.click(screen.getByRole("button", { name: /刪除球員/ }));
    const confirmBtn = screen.getByRole("button", { name: /確認刪除/ });
    expect(confirmBtn).toBeEnabled();

    await user.click(confirmBtn);

    expect(confirmBtn).toBeDisabled();
    expect(confirmBtn).toHaveAttribute("aria-busy", "true");

    release();
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: /確認刪除/ }),
      ).not.toBeInTheDocument(),
    );
  });
});

describe("MembershipSection — transfer loading state", () => {
  it("shows loading and disables confirm button while transferring", async () => {
    const release = holdResponse("post", "/api/teams/team-1/ownership");

    const user = userEvent.setup();
    renderSection({
      player: { ...basePlayer, role: PlayerRole.ADMIN },
      isCurrentOwner: true,
      isSelf: false,
    });

    await user.click(
      screen.getByRole("button", { name: /移轉所有權給此球員/ }),
    );
    const confirmBtn = screen.getByRole("button", { name: /確認移轉/ });
    expect(confirmBtn).toBeEnabled();

    await user.click(confirmBtn);

    expect(confirmBtn).toBeDisabled();
    expect(confirmBtn).toHaveAttribute("aria-busy", "true");

    release();
    await waitFor(() => expect(confirmBtn).not.toHaveAttribute("aria-busy"));
  });
});

describe("MembershipSection — after a transfer", () => {
  function TeamOwner() {
    const { team } = useTeam("team-1");
    return <p>owner: {team?.ownerPlayerId ?? "…"}</p>;
  }

  it("shows the new owner wherever the team is read", async () => {
    let ownerPlayerId = "me";
    server.use(
      http.get("/api/teams/team-1", () =>
        HttpResponse.json({ id: "team-1", ownerPlayerId }),
      ),
      http.post("/api/teams/team-1/ownership", () => {
        ownerPlayerId = basePlayer.id;
        return HttpResponse.json({ id: "team-1", ownerPlayerId });
      }),
    );

    const user = userEvent.setup();
    render(
      <SwrIsolation>
        <TeamOwner />
        <MembershipSection
          player={{ ...basePlayer, role: PlayerRole.ADMIN }}
          teamId="team-1"
          ownerPlayerId="me"
          isCurrentOwner
          isSelf={false}
        />
      </SwrIsolation>,
    );
    expect(await screen.findByText("owner: me")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /移轉所有權給此球員/ }),
    );
    await user.click(screen.getByRole("button", { name: /確認移轉/ }));

    expect(
      await screen.findByText(`owner: ${basePlayer.id}`),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /確認移轉/ }),
    ).not.toBeInTheDocument();
  });
});

describe("MembershipSection — who the delete entry appears for", () => {
  const deleteEntry = () => screen.queryByRole("button", { name: /刪除球員/ });

  it("appears for a player the caller may manage", () => {
    renderSection({ isCurrentOwner: true, isSelf: false });

    expect(deleteEntry()).toBeInTheDocument();
  });

  it("does not appear for the owner's player", () => {
    renderSection({
      player: { ...basePlayer, role: PlayerRole.ADMIN },
      ownerPlayerId: basePlayer.id,
      isCurrentOwner: false,
      isSelf: false,
    });

    expect(deleteEntry()).not.toBeInTheDocument();
  });

  it("does not appear for the caller's own player", () => {
    renderSection({ isCurrentOwner: false, isSelf: true });

    expect(deleteEntry()).not.toBeInTheDocument();
  });
});

describe("MembershipSection — transfer target", () => {
  const transferEntry = () =>
    screen.getByRole("button", { name: /移轉所有權給此球員/ });

  it.each([PlayerRole.MEMBER, PlayerRole.ADMIN])(
    "enables transfer to a joined player with role %s",
    (role) => {
      renderSection({
        player: { ...basePlayer, role },
        isCurrentOwner: true,
        isSelf: false,
      });

      expect(transferEntry()).toBeEnabled();
    },
  );

  it.each([
    [
      "an invited member",
      { ...basePlayer, status: PlayerStatus.INVITED, email: "a@example.com" },
    ],
    [
      "an invited admin",
      {
        ...basePlayer,
        status: PlayerStatus.INVITED,
        email: "a@example.com",
        role: PlayerRole.ADMIN,
      },
    ],
    [
      "an unlinked player",
      { ...basePlayer, status: PlayerStatus.NONE, role: undefined },
    ],
  ])("does not offer transfer to %s", (_case, player) => {
    renderSection({ player, isCurrentOwner: true, isSelf: false });

    expect(
      screen.queryByRole("button", { name: /移轉所有權給此球員/ }),
    ).not.toBeInTheDocument();
  });

  it("says before the transfer who becomes the owner and what each side keeps", async () => {
    renderSection({ isCurrentOwner: true, isSelf: false });

    await userEvent.click(transferEntry());

    expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(
      "移轉後，Alice 將成為擁有者並取得管理員權限；你仍保有管理員身分。",
    );
  });

  it.each([
    ["a caller who is not the owner", { isCurrentOwner: false }],
    [
      "the owner's own player",
      { isCurrentOwner: true, ownerPlayerId: basePlayer.id },
    ],
  ])("does not appear for %s", (_case, props) => {
    renderSection({
      player: { ...basePlayer, role: PlayerRole.ADMIN },
      isSelf: false,
      ...props,
    });

    expect(
      screen.queryByRole("button", { name: /移轉所有權給此球員/ }),
    ).not.toBeInTheDocument();
  });
});

describe("MembershipSection — owner badge", () => {
  it("labels the team's owner player even though its role is admin", () => {
    renderSection({
      player: { ...basePlayer, role: PlayerRole.ADMIN },
      ownerPlayerId: basePlayer.id,
      isCurrentOwner: false,
      isSelf: false,
    });

    expect(screen.getByText("擁有者")).toBeInTheDocument();
  });

  it("does not label an admin who is not the owner", () => {
    renderSection({
      player: { ...basePlayer, role: PlayerRole.ADMIN },
      ownerPlayerId: "someone-else",
      isCurrentOwner: false,
      isSelf: false,
    });

    expect(screen.getByText("管理員")).toBeInTheDocument();
    expect(screen.queryByText("擁有者")).not.toBeInTheDocument();
  });
});

describe("MembershipSection — account search", () => {
  function renderInviteSection() {
    renderSection({
      player: { ...basePlayer, status: PlayerStatus.NONE },
      isCurrentOwner: false,
      isSelf: false,
    });
    return {
      user: userEvent.setup(),
      email: screen.getByRole("textbox", { name: "電子郵件" }),
      invite: screen.getByRole("button", { name: "發送邀請" }),
    };
  }

  it.each([
    [
      "network failure",
      HttpResponse.error(),
      "連線異常",
      "目前無法完成連線，請稍後再試；若問題持續，請確認網路連線。",
    ],
    [
      "server failure",
      HttpResponse.json({}, { status: 500 }),
      "無法查詢這個帳號",
      "伺服器暫時無法處理，請稍後再試一次。",
    ],
    [
      "expired session",
      HttpResponse.json({}, { status: 401 }),
      "登入逾期",
      "請重新登入",
    ],
  ])(
    "shows a %s inline and keeps invitation unavailable",
    async (_, response, title, description) => {
      server.use(http.get("/api/users", () => response));
      const { user, email, invite } = renderInviteSection();

      await user.type(email, "player@example.com");
      await user.click(screen.getByRole("button", { name: "搜尋" }));

      expect(await screen.findByText(title)).toBeVisible();
      expect(screen.getByText(description)).toBeVisible();
      expect(
        screen.queryByText(/邀請將以 email 方式發送/),
      ).not.toBeInTheDocument();
      expect(invite).toBeDisabled();
    },
  );

  it("allows an email invitation only after the search returns 404", async () => {
    const response = deferred();
    server.use(
      http.get("/api/users", async () => {
        await response.promise;
        return HttpResponse.json({}, { status: 404 });
      }),
    );
    const { user, email, invite } = renderInviteSection();

    await user.type(email, "player@example.com");
    expect(invite).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "搜尋" }));
    expect(invite).toBeDisabled();

    response.release();
    expect(await screen.findByText(/邀請將以 email 方式發送/)).toBeVisible();
    expect(invite).toBeEnabled();
  });

  it("keeps the newer result when an earlier search finishes last", async () => {
    const earlierStarted = deferred();
    const earlier = deferred();
    const earlierResponded = deferred();
    server.use(
      http.get("/api/users", async ({ request }) => {
        if (
          new URL(request.url).searchParams.get("email") === "first@example.com"
        ) {
          earlierStarted.release();
          await earlier.promise;
          return HttpResponse.json({}, { status: 404 });
        }
        return HttpResponse.json({ id: "user-2", name: "Second Player" });
      }),
    );
    const onResponse = ({ request }: { request: Request }) => {
      if (
        new URL(request.url).searchParams.get("email") === "first@example.com"
      ) {
        earlierResponded.release();
      }
    };
    server.events.on("response:mocked", onResponse);
    const { user, email, invite } = renderInviteSection();

    await user.type(email, "first@example.com");
    await user.click(screen.getByRole("button", { name: "搜尋" }));
    await earlierStarted.promise;
    await user.clear(email);
    await user.type(email, "second@example.com");
    await user.click(screen.getByRole("button", { name: "搜尋" }));

    try {
      expect(await screen.findByText("Second Player")).toBeVisible();

      await act(async () => {
        earlier.release();
        await earlierResponded.promise;
      });

      expect(screen.getByText("Second Player")).toBeVisible();
      expect(
        screen.queryByText(/邀請將以 email 方式發送/),
      ).not.toBeInTheDocument();
      expect(invite).toBeEnabled();
    } finally {
      server.events.removeListener("response:mocked", onResponse);
    }
  });
});
