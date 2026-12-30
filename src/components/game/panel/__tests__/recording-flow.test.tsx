import { GameCourt } from "@/components/game/court";
import { GamePanel } from "@/components/game/panel";
import { useSubmitEntryDraft } from "@/components/game/panel/moves/oppo";
import { GamePreview } from "@/components/game/preview";
import { Toaster } from "@/components/ui/toaster";
import type { Game, RallySides } from "@/entities/game";
import { Position } from "@/entities/player";
import type { GameDraftMode } from "@/lib/features/game/types";
import { createGame } from "@test/support/fixtures/entities";
import { createRecordedRally } from "@test/support/fixtures/entries";
import { answerEntries } from "@test/support/msw/entries";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import { renderGame } from "@test/support/react/render-game";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse } from "msw";

const PLAYERS = [
  { id: "p1", number: 11, name: "王小明" },
  { id: "p2", number: 12, name: "陳大文" },
  { id: "p3", number: 13 },
  { id: "p4", number: 14, name: "林小華" },
  { id: "p5", number: 15, name: "張小強" },
  { id: "p6", number: 16, name: "李小龍" },
];
const BACK = 11;
const FRONT = 13;

const base = createGame();
const [firstSet] = base.sets;

const gameOf = (entries: Game["sets"][number]["entries"] = []) =>
  createGame({
    result: null,
    teams: {
      ...base.teams,
      home: { ...base.teams.home, players: PLAYERS },
    },
    sets: [
      {
        ...firstSet!,
        result: null,
        options: { ...firstSet!.options, serve: "home" },
        startingLineups: {
          home: {
            ...firstSet!.startingLineups.home,
            starting: PLAYERS.map(({ id }) => ({
              gamePlayerId: id,
              position: Position.OH,
            })),
            liberos: [],
          },
        },
        entries,
      },
    ],
  });

const Recorder = ({ mode }: { mode: GameDraftMode }) => {
  const submit = useSubmitEntryDraft("game-1", mode);
  return (
    <>
      <GameCourt gameId="game-1" mode={mode} />
      <GamePanel gameId="game-1" mode={mode} />
      <GamePreview gameId="game-1" mode={mode} onSubmit={submit} />
      <Toaster />
    </>
  );
};

const open = async (rally?: RallySides) => {
  const mode = rally ? "editing" : "general";
  const puts = answerEntries(() =>
    HttpResponse.json({ entries: [{ id: "e1", seq: 0 }] }),
  );
  const { gameLoaded } = renderGame(
    <PendingWritesOwner>
      <Recorder mode={mode} />
    </PendingWritesOwner>,
    gameOf(
      rally ? [createRecordedRally({ id: "e1", ...(rally as object) })] : [],
    ),
    rally ? { editingEntryIndex: 0 } : {},
  );
  await gameLoaded();
  return puts;
};

const tapPlayer = async (number: number) =>
  userEvent.click(
    await screen.findByText(String(number), {
      selector: "[data-player-card] p",
    }),
  );

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const tap = (name: string | RegExp) => userEvent.click(button(name));
const textOf = (element: HTMLElement) =>
  element.getAttribute("aria-label") ?? element.textContent;
const offered = () =>
  screen
    .getAllByRole("button")
    .filter((element) => element.hasAttribute("aria-pressed"))
    .map(textOf);
const chosen = () =>
  screen.queryAllByRole("button", { pressed: true }).map(textOf);
const title = () =>
  screen.getByRole("button", { current: "step" }).getAttribute("aria-label");
const sendIcon = () => screen.queryByRole("img", { name: "送出" });

const send = async (puts: ReturnType<typeof answerEntries>) => {
  await userEvent.click(screen.getByRole("img", { name: "送出" }));
  await waitFor(() => expect(puts).toHaveLength(1));
  const [entry] = puts[0]!.body as RallySides[];
  return {
    ...(entry!.home && { home: entry!.home }),
    ...(entry!.away && { away: entry!.away }),
  };
};

const by = (action: string, gamePlayerId = "p1") => ({ action, gamePlayerId });

type Look = "win plus" | "win minus" | "loss plus" | "loss minus";
type Cause = [label: string, stored: object, look: Look];
type Row = [player: number, action: string, causes: Cause[]];

const ourPoint = (action: string, gamePlayerId: string, fault?: string) => ({
  home: by(action, gamePlayerId),
  ...(fault && { away: { action: fault } }),
});

const PLAYER_ROWS: Row[] = [
  [
    BACK,
    "發球",
    [
      [
        "對方接發",
        ourPoint("serve-point", "p1", "reception-fault"),
        "win minus",
      ],
    ],
  ],
  [
    FRONT,
    "攔網",
    [["對方攻擊", ourPoint("block-point", "p3", "attack-fault"), "win minus"]],
  ],
  [
    BACK,
    "攻擊",
    [
      ["對方攔網", ourPoint("attack-point", "p1", "block-fault"), "win minus"],
      [
        "對方防守",
        ourPoint("attack-point", "p1", "defense-fault"),
        "win minus",
      ],
    ],
  ],
];

const LOSS_ROWS: Row[] = [
  [
    BACK,
    "攻擊",
    [
      [
        "對方攔網",
        { home: by("attack-fault"), away: { action: "block-point" } },
        "loss plus",
      ],
      ["我方攻擊失誤", { home: by("attack-fault") }, "loss minus"],
    ],
  ],
  [
    FRONT,
    "攔網",
    [
      [
        "對方攻擊",
        {
          home: by("block-fault", "p3"),
          away: { action: "attack-point" },
        },
        "loss plus",
      ],
      ["我方攔網失誤", { home: by("block-fault", "p3") }, "loss minus"],
    ],
  ],
  [
    BACK,
    "接發",
    [
      [
        "對方發球",
        { home: by("reception-fault"), away: { action: "serve-point" } },
        "loss plus",
      ],
      ["我方接發失誤", { home: by("reception-fault") }, "loss minus"],
    ],
  ],
  [
    BACK,
    "防守",
    [
      [
        "對方攻擊",
        { home: by("defense-fault"), away: { action: "attack-point" } },
        "loss plus",
      ],
      ["我方防守失誤", { home: by("defense-fault") }, "loss minus"],
    ],
  ],
];

const move = (outcome: "win" | "loss", action: string) =>
  userEvent.click(
    screen
      .getAllByRole("button", { name: action })
      .find((b) => b.getAttribute("data-move-outcome") === outcome)!,
  );

const lookOf = (element: HTMLElement) =>
  `${element.getAttribute("data-move-outcome")} ${element.getAttribute("data-move-sign")}`;
const looks = () =>
  screen
    .getAllByRole("button")
    .filter((element) => element.hasAttribute("aria-pressed"))
    .map(lookOf);
const actionButton = (look: Look, action: string) =>
  screen
    .getAllByRole("button", { name: action })
    .find((b) => lookOf(b) === look);

const flat = (rows: Row[]) =>
  rows.flatMap(([player, action, causes]) =>
    causes.map(([label, stored]) => [player, action, label, stored] as const),
  );

describe("a point of ours", () => {
  it("shows -- on the side of the opponent while only our player is selected", async () => {
    await open();
    await tapPlayer(BACK);

    expect(screen.getByText("--")).toBeInTheDocument();
  });

  it.each(PLAYER_ROWS)(
    "after player %i wins with %s it offers the faults of the opponent with none chosen",
    async (player, action, causes) => {
      await open();
      await tapPlayer(player);

      expect(actionButton("win plus", action)).toBeDefined();

      await move("win", action);

      expect(offered()).toEqual(causes.map(([label]) => label));
      expect(chosen()).toEqual([]);
      expect(title()).toBe("對方失誤（可略過）");
      expect(looks()).toEqual(causes.map(([, , look]) => look));
      expect(screen.getByTestId("preview-trigger")).toHaveTextContent(/^10/);
    },
  );

  it.each(flat(PLAYER_ROWS))(
    "records player %i, %s, with %s",
    async (player, action, label, stored) => {
      const puts = await open();
      await tapPlayer(player);
      await move("win", action);
      await tap(label);

      expect(await send(puts)).toEqual(stored);
    },
  );

  it.each([
    [BACK, "發球", ourPoint("serve-point", "p1")],
    [FRONT, "攔網", ourPoint("block-point", "p3")],
    [BACK, "攻擊", ourPoint("attack-point", "p1")],
  ])(
    "sends player %i's %s without a fault of the opponent",
    async (player, action, stored) => {
      const puts = await open();
      await tapPlayer(player);
      await move("win", action);

      expect(await send(puts)).toEqual(stored);
    },
  );

  it("leaves the fault of the opponent out again after a second tap on it", async () => {
    const puts = await open();
    await tapPlayer(BACK);
    await move("win", "攻擊");
    await tap("對方防守");
    await tap("對方防守");

    expect(chosen()).toEqual([]);
    expect(await send(puts)).toEqual(ourPoint("attack-point", "p1"));
  });

  it("keeps the fault of the opponent when the same action is tapped again", async () => {
    const puts = await open();
    await tapPlayer(BACK);
    await move("win", "攻擊");
    await tap("對方防守");
    await userEvent.click(
      screen.getByRole("button", { name: "11 號 王小明 得失分紀錄" }),
    );
    await move("win", "攻擊");

    expect(await send(puts)).toEqual(
      ourPoint("attack-point", "p1", "defense-fault"),
    );
  });
});

describe("a point lost by our player", () => {
  it.each(LOSS_ROWS)(
    "after player %i loses on %s it waits for a cause",
    async (player, action, causes) => {
      await open();
      await tapPlayer(player);

      expect(actionButton("loss minus", action)).toBeDefined();

      await move("loss", action);

      expect(offered()).toEqual(causes.map(([label]) => label));
      expect(chosen()).toEqual([]);
      expect(title()).toBe("對方得分");
      expect(looks()).toEqual(causes.map(([, , look]) => look));
      expect(screen.getByTestId("preview-trigger")).toHaveTextContent(/^01/);
      expect(sendIcon()).not.toBeInTheDocument();
    },
  );

  it.each(flat(LOSS_ROWS))(
    "records player %i, %s, caused by %s",
    async (player, action, label, stored) => {
      const puts = await open();
      await tapPlayer(player);
      await move("loss", action);
      await tap(label);

      expect(await send(puts)).toEqual(stored);
    },
  );

  it.each([
    ["發球", "我方發球失誤", "serve-fault"],
    ["二傳", "我方二傳失誤", "setting-fault"],
  ])(
    "chooses the only cause of a %s fault and keeps it through a second tap",
    async (action, label, stored) => {
      const puts = await open();
      await tapPlayer(BACK);

      expect(actionButton("loss minus", action)).toBeDefined();

      await move("loss", action);

      expect(chosen()).toEqual([label]);
      expect(looks()).toEqual(["loss minus"]);

      await tap(label);

      expect(offered()).toEqual([label]);
      expect(chosen()).toEqual([label]);
      expect(await send(puts)).toEqual({ home: by(stored) });
    },
  );

  it("waits for a new cause after a second tap takes the chosen one back", async () => {
    await open();
    await tapPlayer(BACK);
    await move("loss", "接發");
    await tap("對方發球");
    await tap("對方發球");

    expect(chosen()).toEqual([]);
    expect(sendIcon()).not.toBeInTheDocument();
  });

  it("drops the action with the player, so the point can be recorded against nobody", async () => {
    const puts = await open();
    await tapPlayer(BACK);
    await move("loss", "攻擊");
    await tap("我方攻擊失誤");
    await tapPlayer(BACK);

    expect(sendIcon()).not.toBeInTheDocument();

    await tap(/不指定球員$/);
    await tap("對方攻擊");

    expect(await send(puts)).toEqual({ away: { action: "attack-point" } });
  });
});

describe("a point without one of our players", () => {
  it("starts with the two sides that can lose it", async () => {
    await open();

    expect(offered()).toEqual(["對方失分對方自己失誤", "我方失分不指定球員"]);
    expect(looks()).toEqual(["win minus", "loss minus"]);
    expect(title()).toBe("點選上方球員，或下方失分方");
  });

  it.each([
    [
      "我方失分",
      ["對方發球", "對方攻擊", "我方輪轉失誤"],
      ["loss plus", "loss plus", "loss minus"],
    ],
    [
      "對方失分",
      [
        "對方發球失誤",
        "對方攔網失誤",
        "對方攻擊失誤",
        "對方防守失誤",
        "對方二傳失誤",
        "對方輪轉失誤",
      ],
      Array(6).fill("win minus"),
    ],
  ])("offers the causes of %s with none chosen", async (side, causes, look) => {
    await open();
    await tap(new RegExp(`^${side}\\s*(不指定|對方自己)`));

    expect(offered()).toEqual(causes);
    expect(chosen()).toEqual([]);
    expect(title()).toBe(`${side}原因`);
    expect(looks()).toEqual(look);
    expect(sendIcon()).not.toBeInTheDocument();
  });

  it.each([
    ["我方失分", "對方發球", { away: { action: "serve-point" } }],
    ["我方失分", "對方攻擊", { away: { action: "attack-point" } }],
    ["我方失分", "我方輪轉失誤", { home: { action: "rotation-fault" } }],
    ["對方失分", "對方發球失誤", { away: { action: "serve-fault" } }],
    ["對方失分", "對方攔網失誤", { away: { action: "block-fault" } }],
    ["對方失分", "對方攻擊失誤", { away: { action: "attack-fault" } }],
    ["對方失分", "對方防守失誤", { away: { action: "defense-fault" } }],
    ["對方失分", "對方二傳失誤", { away: { action: "setting-fault" } }],
    ["對方失分", "對方輪轉失誤", { away: { action: "rotation-fault" } }],
  ])("records %s, %s", async (side, cause, stored) => {
    const puts = await open();
    await tap(new RegExp(`^${side}\\s*(不指定|對方自己)`));
    await tap(cause);

    expect(await send(puts)).toEqual(stored);
  });

  it.each([
    ["我方失分", /^01/],
    ["對方失分", /^10/],
  ])(
    "shows the point of %s on the preview before a cause is chosen",
    async (side, score) => {
      await open();
      await tap(new RegExp(`^${side}\\s*(不指定|對方自己)`));

      expect(screen.getByTestId("preview-trigger")).toHaveTextContent(score);
    },
  );

  it("drops the cause when the other side is chosen instead", async () => {
    await open();
    await tap(/對方自己失誤$/);
    await tap("對方發球失誤");
    await tap("點選上方球員，或下方失分方");
    await tap(/不指定球員$/);

    expect(chosen()).toEqual([]);
    expect(sendIcon()).not.toBeInTheDocument();
  });

  it("takes the point back from the preview when a player is selected instead", async () => {
    await open();
    await tap(/對方自己失誤$/);
    await tap("點選上方球員，或下方失分方");
    await tapPlayer(BACK);

    expect(screen.getByTestId("preview-trigger")).toHaveTextContent(/^00/);
  });

  it("goes forward to the causes again after returning to the first step", async () => {
    await open();
    await tap(/不指定球員$/);
    await tap("點選上方球員，或下方失分方");
    await tap("我方失分原因");

    expect(title()).toBe("我方失分原因");
  });

  it("keeps the cause through a second tap on it", async () => {
    await open();
    await tap(/對方自己失誤$/);
    await tap("對方發球失誤");
    await tap("對方發球失誤");

    expect(chosen()).toEqual(["對方發球失誤"]);
  });
});

describe("the title of a selected player", () => {
  it.each([
    [BACK, "11 號 王小明 得失分紀錄"],
    [FRONT, "13 號 得失分紀錄"],
  ])("names player %i", async (number, expected) => {
    await open();
    await tapPlayer(number);

    expect(title()).toBe(expected);
  });
});

describe("editing a recorded rally", () => {
  it.each<[string, RallySides, string[]]>([
    [
      "our point with its fault",
      {
        home: { action: "attack-point", gamePlayerId: "p1" },
        away: { action: "defense-fault" },
      },
      ["對方防守"],
    ],
    [
      "our point without a fault",
      { home: { action: "attack-point", gamePlayerId: "p1" } },
      [],
    ],
    [
      "our fault alone",
      { home: { action: "reception-fault", gamePlayerId: "p1" } },
      ["我方接發失誤"],
    ],
    [
      "a rotation fault of ours",
      { home: { action: "rotation-fault" } },
      ["我方輪轉失誤"],
    ],
    [
      "a point of the opponent alone",
      { away: { action: "attack-point" } },
      ["對方攻擊"],
    ],
    [
      "a fault of the opponent alone",
      { away: { action: "setting-fault" } },
      ["對方二傳失誤"],
    ],
  ])("opens %s with the stored choice", async (_name, rally, expected) => {
    await open(rally);

    expect(chosen()).toEqual(expected);
  });

  it.each<[string, RallySides, string]>([
    ["we lost", { away: { action: "attack-point" } }, "對方失分"],
    ["we won", { away: { action: "attack-fault" } }, "我方失分"],
  ])(
    "refuses the side that would change the winner of a rally %s",
    async (_name, rally, side) => {
      await open(rally);
      await userEvent.click(
        screen.getByRole("button", { name: "點選上方球員，或下方失分方" }),
      );
      await tap(new RegExp(`^${side}\\s*(不指定|對方自己)`));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "目前無法變更這一球的得分方",
      );
      expect(title()).toBe("點選上方球員，或下方失分方");
    },
  );

  it("refuses an action that would turn a rally our player lost into our point", async () => {
    await open({ home: { action: "reception-fault", gamePlayerId: "p1" } });
    await tap("11 號 王小明 得失分紀錄");
    await move("win", "發球");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "目前無法變更這一球的得分方",
    );
    expect(title()).toBe("11 號 王小明 得失分紀錄");
  });

  it("shows -- on both sides after our player is taken off a fault of ours", async () => {
    await open({ home: { action: "attack-fault", gamePlayerId: "p1" } });
    await tapPlayer(BACK);

    expect(screen.getAllByText("--")).toHaveLength(2);
  });

  it("adds our player to a rally recorded without one", async () => {
    const puts = await open({ away: { action: "serve-point" } });
    await tapPlayer(BACK);
    await move("loss", "接發");
    await tap("對方發球");

    expect(await send(puts)).toEqual({
      home: by("reception-fault"),
      away: { action: "serve-point" },
    });
  });

  it("takes our player off a rally that may stand without one", async () => {
    const puts = await open({
      home: { action: "defense-fault", gamePlayerId: "p1" },
      away: { action: "attack-point" },
    });
    await tapPlayer(BACK);

    expect(sendIcon()).not.toBeInTheDocument();

    await tap(/不指定球員$/);
    await tap("對方攻擊");

    expect(await send(puts)).toEqual({ away: { action: "attack-point" } });
  });
});
