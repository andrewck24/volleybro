import Game from "@/components/game";
import GameOverview from "@/components/game/overview";
import { Toaster } from "@/components/ui/toaster";
import type { RallySides } from "@/entities/game";
import { gameActions } from "@/lib/features/game/game-slice";
import type { GameView } from "@/lib/features/game/types";
import { createRecordedRally } from "@test/support/fixtures/entries";
import { deferred } from "@test/support/gates";
import { answerEntries } from "@test/support/msw/entries";
import { server } from "@test/support/msw/server";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import {
  BACK,
  by,
  FRONT,
  gameOf,
  ourPoint,
} from "@test/support/fixtures/record-rally";
import {
  chosen,
  move,
  send,
  tap,
  tapPlayer,
} from "@test/support/react/record-rally";
import { renderGame } from "@test/support/react/render-game";
import { anyToast, dismissToast } from "@test/support/react/toasts";
import { seedActiveTeamPreference } from "@test/support/storage/active-team-preference";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";

vi.mock("next/navigation", () => ({
  usePathname: () => "/game/game-1",
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}));

const PREFERENCE = "預選得失分動作";

type Options = { rally?: RallySides; userId?: string };

const open = async ({ rally, userId }: Options = {}) => {
  const puts = answerEntries(() =>
    HttpResponse.json({ entries: [{ id: "e1", seq: 0 }] }),
  );
  server.use(
    http.get("/api/teams/:teamId/players", () => HttpResponse.json([])),
  );
  const game = gameOf(
    rally ? [createRecordedRally({ id: "e1", ...(rally as object) })] : [],
  );
  const view = renderGame(
    <PendingWritesOwner>
      <Game gameId="game-1" setIndex={0} />
      <Toaster />
    </PendingWritesOwner>,
    game,
    { userId },
  );
  await view.gameLoaded();
  await screen.findByRole("button", { name: "比賽設定" });
  if (rally)
    act(() => {
      view.store.dispatch(
        gameActions.setEditingEntryStatus({
          game: game as unknown as GameView,
          entryIndex: 0,
        }),
      );
    });
  return { ...view, puts };
};

const openPreference = async () => {
  await userEvent.click(screen.getByRole("button", { name: "比賽設定" }));
  await userEvent.click(screen.getByRole("tab", { name: "記錄偏好" }));
  return screen.getByRole("switch", { name: PREFERENCE });
};

const closeSettings = async () => {
  await userEvent.click(screen.getByRole("button", { name: "關閉" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: "比賽設定" }),
    ).not.toBeInTheDocument(),
  );
};

const togglePreference = async () => {
  const toggle = await openPreference();
  await waitFor(() => expect(toggle).toBeEnabled());
  await userEvent.click(toggle);
  await closeSettings();
};

const turnedOn = async (options?: Options) => {
  const first = await open({ userId: options?.userId });
  await togglePreference();
  first.unmount();
  return open(options);
};

const isPreferenceOn = async () => {
  const toggle = await openPreference();
  await waitFor(() => expect(toggle).toBeEnabled());
  const isOn = toggle.getAttribute("aria-checked") === "true";
  await closeSettings();
  return isOn;
};

const reopenActions = () => tap("11 號 王小明 得失分紀錄");
const reopenFrontActions = () => tap("13 號 得失分紀錄");

type Row = [
  name: string,
  player: number,
  outcome: "win" | "loss",
  action: string,
  label: string,
  stored: object,
  other: RallySides,
];

const ROWS: Row[] = [
  [
    "serve point",
    BACK,
    "win",
    "發球",
    "對方接發",
    ourPoint("serve-point", "p1", "reception-fault"),
    { home: { action: "attack-point", gamePlayerId: "p1" } },
  ],
  [
    "block point",
    FRONT,
    "win",
    "攔網",
    "對方攻擊",
    ourPoint("block-point", "p3", "attack-fault"),
    { home: { action: "attack-point", gamePlayerId: "p3" } },
  ],
  [
    "attack point",
    BACK,
    "win",
    "攻擊",
    "對方防守",
    ourPoint("attack-point", "p1", "defense-fault"),
    { home: { action: "serve-point", gamePlayerId: "p1" } },
  ],
  [
    "attack fault",
    BACK,
    "loss",
    "攻擊",
    "我方攻擊失誤",
    { home: by("attack-fault") },
    { home: { action: "setting-fault", gamePlayerId: "p1" } },
  ],
  [
    "reception fault",
    BACK,
    "loss",
    "接發",
    "對方發球",
    { home: by("reception-fault"), away: { action: "serve-point" } },
    { home: { action: "setting-fault", gamePlayerId: "p1" } },
  ],
  [
    "block fault",
    FRONT,
    "loss",
    "攔網",
    "對方攻擊",
    { home: by("block-fault", "p3"), away: { action: "attack-point" } },
    { home: { action: "setting-fault", gamePlayerId: "p3" } },
  ],
  [
    "defense fault",
    BACK,
    "loss",
    "防守",
    "對方攻擊",
    { home: by("defense-fault"), away: { action: "attack-point" } },
    { home: { action: "setting-fault", gamePlayerId: "p1" } },
  ],
];

beforeEach(() => localStorage.clear());
afterEach(async () => {
  vi.restoreAllMocks();
  await dismissToast();
});

describe("with 預選得失分動作 on", () => {
  it.each(ROWS)(
    "chooses in advance and stores it for a %s",
    async (_name, player, outcome, action, label, stored) => {
      const { puts } = await turnedOn();
      await tapPlayer(player);
      await move(outcome, action);

      expect(chosen()).toEqual([label]);
      expect(await send(puts)).toEqual(stored);
    },
  );

  it.each(ROWS)(
    "while editing, chooses in advance once a %s replaces the stored action",
    async (_name, player, outcome, action, label, stored, other) => {
      const { puts } = await turnedOn({ rally: other });
      await (player === BACK ? reopenActions() : reopenFrontActions());
      await move(outcome, action);

      expect(chosen()).toEqual([label]);
      expect(await send(puts)).toEqual(stored);
    },
  );

  it.each<[string, RallySides]>([
    ["a point", { home: { action: "attack-point", gamePlayerId: "p1" } }],
    ["a loss", { home: { action: "reception-fault", gamePlayerId: "p1" } }],
  ])(
    "while editing %s, never fills what the stored action left out, also after a change of player",
    async (_name, rally) => {
      await turnedOn({ rally });
      const dialog = screen.getByRole("dialog", { name: "編輯逐球紀錄" });
      await tapPlayer(BACK, dialog);
      await tapPlayer(BACK, dialog);
      const isPoint = rally.home!.action === "attack-point";
      await move(isPoint ? "win" : "loss", isPoint ? "攻擊" : "接發");

      expect(chosen()).toEqual([]);
    },
  );

  it("sends our point without a fault after a second tap clears it", async () => {
    const { puts } = await turnedOn();
    await tapPlayer(BACK);
    await move("win", "攻擊");
    await tap("對方防守");

    expect(chosen()).toEqual([]);
    expect(await send(puts)).toEqual(ourPoint("attack-point", "p1"));
  });

  it("waits for a cause after a second tap clears the one of a loss", async () => {
    await turnedOn();
    await tapPlayer(BACK);
    await move("loss", "接發");
    await tap("對方發球");

    expect(chosen()).toEqual([]);
    expect(screen.queryByRole("img", { name: "送出" })).not.toBeInTheDocument();
  });

  it("still chooses the only cause of a serve fault", async () => {
    await turnedOn();
    await tapPlayer(BACK);
    await move("loss", "發球");

    expect(chosen()).toEqual(["我方發球失誤"]);
  });

  it.each(["我方失分", "對方失分"])(
    "chooses nothing for %s without a player",
    async (side) => {
      await turnedOn();
      await tap(new RegExp(`^${side}\\s*(不指定|對方自己)`));

      expect(chosen()).toEqual([]);
    },
  );
});

describe("the preference", () => {
  it("is off until the recorder turns it on", async () => {
    await open();
    await tapPlayer(BACK);
    await move("win", "攻擊");

    expect(chosen()).toEqual([]);
    expect(await isPreferenceOn()).toBe(false);
  });

  it("applies from the next action when it changes during a rally", async () => {
    await open();
    await tapPlayer(BACK);
    await move("win", "攻擊");
    await togglePreference();

    expect(chosen()).toEqual([]);

    await reopenActions();
    await move("win", "攻擊");

    expect(chosen()).toEqual([]);

    await reopenActions();
    await move("win", "發球");

    expect(chosen()).toEqual(["對方接發"]);
  });

  it("survives a reload, on and off again", async () => {
    const first = await turnedOn();

    expect(await isPreferenceOn()).toBe(true);

    await togglePreference();
    first.unmount();
    await open();

    expect(await isPreferenceOn()).toBe(false);
  });

  it("belongs to one account of the device", async () => {
    const first = await open({ userId: "account-a" });
    await togglePreference();
    first.unmount();

    const second = await open({ userId: "account-b" });
    await tapPlayer(BACK);
    await move("win", "攻擊");

    expect(chosen()).toEqual([]);
    expect(await isPreferenceOn()).toBe(false);
    second.unmount();

    await open({ userId: "account-a" });

    expect(await isPreferenceOn()).toBe(true);
  });

  it("stops applying when another account signs in on the open page", async () => {
    await turnedOn({ userId: "account-a" });

    act(() => {
      seedActiveTeamPreference("account-b", "team-1");
      window.dispatchEvent(
        new StorageEvent("storage", { key: "active-team-account" }),
      );
    });
    await tapPlayer(BACK);
    await move("win", "攻擊");

    expect(chosen()).toEqual([]);
  });

  it("still applies to a remembered account when the account read fails", async () => {
    const first = await open({ userId: "account-a" });
    await togglePreference();
    first.unmount();
    seedActiveTeamPreference("account-a", "team-1");
    const opening = open({ userId: "account-a" });
    server.use(
      http.get("/api/users", () => new HttpResponse(null, { status: 500 })),
    );
    await opening;
    await tapPlayer(BACK);
    await move("win", "攻擊");

    expect(chosen()).toEqual(["對方防守"]);
    expect(await isPreferenceOn()).toBe(true);
  });

  it("is off when the storage cannot be read", async () => {
    const first = await open();
    await togglePreference();
    first.unmount();
    const read = Storage.prototype.getItem;
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (
      this: Storage,
      key,
    ) {
      if (key.startsWith("cause-preselection:")) throw new Error("denied");
      return read.call(this, key);
    });

    await open();
    await tapPlayer(BACK);
    await move("win", "攻擊");

    expect(chosen()).toEqual([]);
    expect(await isPreferenceOn()).toBe(false);
  });

  it("stays off and says so when the choice cannot be saved", async () => {
    const write = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (key.startsWith("cause-preselection:")) throw new Error("full");
      write.call(this, key, value);
    });
    await open();
    const toggle = await openPreference();
    await waitFor(() => expect(toggle).toBeEnabled());
    await userEvent.click(toggle);

    expect(toggle).not.toBeChecked();
    await waitFor(() =>
      expect(anyToast().map((title) => title.textContent)).toEqual([
        "發生錯誤",
      ]),
    );
  });

  it("cannot be changed while the account is unknown", async () => {
    const gate = deferred();
    const opening = open();
    server.use(
      http.get("/api/users", async () => {
        await gate.promise;
        return HttpResponse.json({ id: "late" });
      }),
    );
    await opening;
    const toggle = await openPreference();

    expect(toggle).toBeDisabled();

    await act(async () => gate.release());
  });
});

describe("the tabs of 比賽設定", () => {
  it("open on 比賽 and are operated by the keyboard", async () => {
    await open();
    await userEvent.click(screen.getByRole("button", { name: "比賽設定" }));
    const settings = within(screen.getByRole("dialog", { name: "比賽設定" }));
    const match = settings.getByRole("tab", { name: "比賽" });

    expect(match).toHaveAttribute("aria-selected", "true");
    expect(settings.getByText("本局設定")).toBeVisible();

    act(() => match.focus());
    await userEvent.keyboard("{ArrowRight}");
    const toggle = settings.getByRole("switch", { name: PREFERENCE });

    expect(settings.getByRole("tab", { name: "記錄偏好" })).toHaveFocus();
    expect(toggle).toHaveAccessibleDescription(/可以直接送出/);

    await waitFor(() => expect(toggle).toBeEnabled());
    act(() => toggle.focus());
    await userEvent.keyboard(" ");

    expect(toggle).toBeChecked();
  });

  it("toggle the preference when its row is clicked", async () => {
    await open();
    const toggle = await openPreference();
    await waitFor(() => expect(toggle).toBeEnabled());
    await userEvent.click(screen.getByText(PREFERENCE));

    expect(toggle).toBeChecked();
  });

  it("drop 已儲存 of the match when the tab changes", async () => {
    server.use(
      http.put("/api/games/game-1/format", () => HttpResponse.json(gameOf())),
    );
    await open();
    await userEvent.click(screen.getByRole("button", { name: "比賽設定" }));
    await userEvent.click(screen.getByRole("button", { name: /^賽制/ }));
    await userEvent.click(screen.getByRole("button", { name: "BO5" }));
    await userEvent.click(screen.getByRole("button", { name: "完成" }));
    await screen.findByText("已儲存");
    act(() => screen.getByRole("tab", { name: "比賽" }).focus());
    await userEvent.keyboard("{ArrowRight}");

    expect(screen.queryByText("已儲存")).not.toBeInTheDocument();
  });

  it("are on the overview page too, with the same preference", async () => {
    const first = await open();
    await togglePreference();
    first.unmount();
    renderGame(<GameOverview gameId="game-1" />, gameOf());

    await userEvent.click(
      await screen.findByRole("button", { name: "比賽設定" }),
    );
    await userEvent.click(screen.getByRole("tab", { name: "記錄偏好" }));

    await waitFor(() =>
      expect(screen.getByRole("switch", { name: PREFERENCE })).toBeChecked(),
    );
  });
});
