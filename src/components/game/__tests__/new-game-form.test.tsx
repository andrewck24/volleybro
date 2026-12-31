import { ActionButton } from "@/components/layout/nav/action-button";
import { format } from "date-fns";
import { zhTW } from "date-fns/locale";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useEffect, useState } from "react";
import { useSWRConfig } from "swr";

import { deferred } from "@test/support/gates";
import { server } from "@test/support/msw/server";
import { SwrIsolation } from "@test/support/react/swr-isolation";

const mockRouterPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockRouterPush }),
}));

const openEditor = async (
  user: ReturnType<typeof userEvent.setup>,
  drawer: HTMLElement,
  label: string,
) => {
  await user.click(
    await within(drawer).findByRole("button", { name: new RegExp(label) }),
  );
  return screen.findByRole("dialog", { name: label });
};

const finish = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: "完成" }));

const emptyLineup = {
  options: { liberoReplaceMode: 0, liberoReplacePosition: "" },
  starting: [],
  liberos: [],
  substitutes: [],
};
const secondLineup = { ...emptyLineup, substitutes: [{ id: "p1" }] };
const team = {
  id: "team-1",
  name: "測試隊伍",
  lineups: [emptyLineup, secondLineup],
};

let revalidateTeam: () => Promise<unknown>;
const RevalidateTeam = () => {
  const { mutate } = useSWRConfig();
  useEffect(() => {
    revalidateTeam = () => mutate("/api/teams/team-1");
  }, [mutate]);
  return null;
};

beforeEach(() => {
  server.use(http.get("/api/teams/team-1", () => HttpResponse.json(team)));
});

const openDialog = async () => {
  const user = userEvent.setup();
  render(
    <SwrIsolation>
      <ActionButton teamId="team-1" />
      <RevalidateTeam />
    </SwrIsolation>,
  );
  await user.click(screen.getByRole("button", { name: "新增比賽" }));
  const dialog = await screen.findByRole("dialog");
  return { user, dialog };
};

describe("ActionButton / NewGameForm home team name", () => {
  let createBody:
    | {
        info: { format: unknown };
        teams: { home: { name: string; nickname?: string } };
      }
    | undefined;

  beforeEach(() => {
    createBody = undefined;
    server.use(
      http.get("/api/teams/team-1/players", () => HttpResponse.json([])),
      http.post("/api/games", async ({ request }) => {
        createBody = (await request.json()) as typeof createBody;
        return HttpResponse.json({ id: "game-1" });
      }),
    );
  });

  it("shows and submits the team name when the team was not cached before the dialog opened", async () => {
    const { user, dialog } = await openDialog();

    const editor = await openEditor(user, dialog, "隊伍資訊");
    expect(await within(editor).findByLabelText("我方名稱")).toHaveValue(
      "測試隊伍",
    );

    await finish(user);
    await user.click(within(dialog).getByRole("button", { name: "建立比賽" }));
    await waitFor(() => expect(createBody?.teams.home.name).toBe("測試隊伍"));
  });

  it.each([false, true])(
    "copies the team short name unless cleared (cleared: %s)",
    async (clear) => {
      server.use(
        http.get("/api/teams/team-1", () =>
          HttpResponse.json({ ...team, nickname: "測隊" }),
        ),
      );
      const { user, dialog } = await openDialog();
      const editor = await openEditor(user, dialog, "隊伍資訊");
      const shortName = within(editor).getByLabelText("我方簡稱");
      expect(shortName).toHaveValue("測隊");
      if (clear) await user.clear(shortName);

      await finish(user);
      await user.click(
        within(dialog).getByRole("button", { name: "建立比賽" }),
      );
      await waitFor(() =>
        expect(createBody?.teams.home.nickname).toBe(clear ? "" : "測隊"),
      );
    },
  );

  it("creates without filling in a row", async () => {
    const { user, dialog } = await openDialog();
    expect(
      await within(dialog).findByRole("button", { name: "場次與組別 未填寫" }),
    ).toBeVisible();
    await user.click(within(dialog).getByRole("button", { name: "建立比賽" }));
    await waitFor(() => expect(createBody).toBeDefined());
    expect(createBody?.teams.home.name).toBe("測試隊伍");
    for (const field of ["number", "phase", "division", "category"])
      expect(createBody?.info).not.toHaveProperty(field);
    expect(createBody?.info).toHaveProperty("time.date");
    await waitFor(() =>
      expect(mockRouterPush).toHaveBeenCalledWith("/game/game-1"),
    );
  });

  it("keeps a home team name the user typed", async () => {
    const { user, dialog } = await openDialog();

    const editor = await openEditor(user, dialog, "隊伍資訊");
    const field = await within(editor).findByLabelText("我方名稱");
    await user.clear(field);
    await user.type(field, "自訂隊名");
    await finish(user);
    await user.click(within(dialog).getByRole("button", { name: "建立比賽" }));

    await waitFor(() => expect(createBody?.teams.home.name).toBe("自訂隊名"));
  });

  it.each([
    ["淘汰賽", "男排", "成年", 1, 1, 1],
    ["排位賽", "女排", "青年", 2, 2, 2],
    ["資格賽", "混排", "少年", 3, 3, 3],
    ["決賽", "女排", "成年", 4, 2, 1],
  ])(
    "submits %s, %s and %s with their stored values",
    async (
      phase,
      division,
      category,
      phaseValue,
      divisionValue,
      categoryValue,
    ) => {
      const { user, dialog } = await openDialog();
      const editor = await openEditor(user, dialog, "場次與組別");
      for (const label of ["比賽階段", "組別", "年齡組"]) {
        expect(
          within(within(editor).getByRole("group", { name: label })).getByRole(
            "button",
            { name: "不指定" },
          ),
        ).toHaveAttribute("aria-pressed", "true");
      }
      for (const name of [phase, division, category])
        await user.click(within(editor).getByRole("button", { name }));
      await finish(user);
      await user.click(
        within(dialog).getByRole("button", { name: "建立比賽" }),
      );
      await waitFor(() =>
        expect(createBody?.info).toMatchObject({
          phase: phaseValue,
          division: divisionValue,
          category: categoryValue,
        }),
      );
    },
  );

  it("opens the calendar from the field labelled as the match date", async () => {
    const { user, dialog } = await openDialog();
    const editor = await openEditor(user, dialog, "比賽名稱與日期");

    await user.click(await within(editor).findByLabelText("比賽日期"));

    expect(await screen.findByRole("grid")).toBeInTheDocument();
  });

  it("keeps the chosen format as a draft and creates the match with it", async () => {
    const { user, dialog } = await openDialog();
    const row = await within(dialog).findByRole("button", {
      name: "賽制 BO3 · 每局 25 分 · 決勝局 15 分",
    });

    await user.click(row);
    await user.click(screen.getByRole("button", { name: "BO5" }));
    const everySet = screen.getByRole("group", { name: "每局目標分數" });
    await user.click(within(everySet).getByRole("button", { name: "自訂" }));
    const points = screen.getByLabelText("每局目標分數自訂分數");
    await user.type(points, "100");
    expect(points).toHaveAccessibleDescription("請輸入 1 到 99 的整數。");
    expect(screen.getByRole("button", { name: "完成" })).toBeDisabled();
    await user.clear(points);
    await user.type(points, "21");
    await user.click(screen.getByRole("button", { name: "完成" }));

    await waitFor(() =>
      expect(row).toHaveAccessibleName("賽制 BO5 · 每局 21 分 · 決勝局 15 分"),
    );
    expect(createBody).toBeUndefined();
    await user.click(within(dialog).getByRole("button", { name: "建立比賽" }));
    await waitFor(() =>
      expect(createBody?.info.format).toEqual({
        maxSets: 5,
        targetScore: 21,
        decidingSetTargetScore: 15,
      }),
    );
  });

  it("creates a match without a set limit", async () => {
    const { user, dialog } = await openDialog();

    await openEditor(user, dialog, "賽制");
    await user.click(screen.getByRole("button", { name: "不限局數" }));
    await user.click(screen.getByRole("button", { name: "完成" }));
    await user.click(
      await within(dialog).findByRole("button", { name: "建立比賽" }),
    );

    await waitFor(() =>
      expect(createBody?.info.format).toMatchObject({ maxSets: null }),
    );
  });

  it("does not reset form defaults on an unrelated render", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 1, 12));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const Parent = () => {
      const [count, setCount] = useState(0);
      return (
        <>
          <ActionButton teamId="team-1" />
          <button onClick={() => setCount((value) => value + 1)}>
            render {count}
          </button>
          <RevalidateTeam />
        </>
      );
    };
    try {
      render(
        <SwrIsolation>
          <Parent />
        </SwrIsolation>,
      );
      await user.click(screen.getByRole("button", { name: "新增比賽" }));
      const dialog = await screen.findByRole("dialog");

      const initialDate = format(new Date(2026, 0, 1), "PPP", { locale: zhTW });
      const nextDate = format(new Date(2026, 0, 2), "PPP", { locale: zhTW });
      const visibleDate = await within(dialog).findByText(initialDate);
      vi.setSystemTime(new Date(2026, 0, 2, 12));
      fireEvent.click(screen.getByText("render 0"));

      expect(visibleDate).toBeInTheDocument();
      expect(within(dialog).queryByText(nextDate)).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  describe("when the team is renamed while the info form is open", () => {
    const renameTeamAndRevalidate = async () => {
      server.use(
        http.get("/api/teams/team-1", () =>
          HttpResponse.json({ ...team, name: "新隊名" }),
        ),
      );
      await act(() => revalidateTeam());
    };

    it("keeps a home team name the user is typing", async () => {
      const { user, dialog } = await openDialog();

      const editor = await openEditor(user, dialog, "隊伍資訊");
      const field = await within(editor).findByLabelText("我方名稱");
      await user.clear(field);
      await user.type(field, "自訂隊名");
      await renameTeamAndRevalidate();

      expect(field).toHaveValue("自訂隊名");
    });

    it("keeps another field the user is typing while the untouched home team name follows the rename", async () => {
      const { user, dialog } = await openDialog();

      const editor = await openEditor(user, dialog, "隊伍資訊");
      const opponent = await within(editor).findByLabelText("對手名稱");
      await user.type(opponent, "對手隊");
      await renameTeamAndRevalidate();

      await waitFor(() =>
        expect(within(editor).getByLabelText("我方名稱")).toHaveValue("新隊名"),
      );
      expect(opponent).toHaveValue("對手隊");
    });
  });
});

describe("ActionButton / NewGameForm creation failure", () => {
  beforeEach(() => {
    mockRouterPush.mockClear();
  });

  it("keeps the dialog open and the match info filled after a failed creation", async () => {
    let createBody: unknown;
    server.use(
      http.get("/api/teams/team-1/players", () =>
        HttpResponse.json([
          { id: "p1", name: "選手一", number: 4, status: "Joined" },
        ]),
      ),
      http.post("/api/games", async ({ request }) => {
        createBody = await request.json();
        return HttpResponse.json(
          { code: "UNEXPECTED", reason: "UNEXPECTED" },
          { status: 500 },
        );
      }),
    );

    const user = userEvent.setup();
    render(
      <SwrIsolation>
        <ActionButton teamId="team-1" />
      </SwrIsolation>,
    );

    await user.click(screen.getByRole("button", { name: "新增比賽" }));

    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByRole("button", {
        name: "隊伍資訊 我方 測試隊伍 對手",
      }),
    ).toBeInTheDocument();

    const roster = await openEditor(user, dialog, "出賽名單");
    await user.click(within(roster).getByRole("radio", { name: "2" }));
    expect(within(roster).getByText("選手一")).toBeVisible();
    await finish(user);

    await user.click(within(dialog).getByRole("button", { name: "建立比賽" }));

    await waitFor(() =>
      expect(createBody).toMatchObject({
        teams: {
          home: {
            id: "team-1",
            lineup: secondLineup,
            players: [{ playerId: "p1", name: "選手一", number: 4 }],
          },
        },
      }),
    );
    await waitFor(() =>
      expect(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: "建立比賽",
        }),
      ).toBeEnabled(),
    );

    expect(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "出賽名單 1 人",
      }),
    ).toBeInTheDocument();
    expect(mockRouterPush).not.toHaveBeenCalled();
  });
});

describe("editing the roster for this match", () => {
  const teamPlayers = Array.from({ length: 10 }, (_, index) => ({
    id: `p${index + 1}`,
    name: `選手 ${index + 1}`,
    number: index + 1,
    status: "Joined",
  }));
  const starting = [{ id: "p1", position: "MB" }];
  const liberos = [{ id: "p2" }, { id: "p3" }];
  const lineup = {
    options: { liberoReplaceMode: 2, liberoReplacePosition: "MB" },
    starting,
    liberos,
    substitutes: [{ id: "p4" }],
  };

  const setLineup = (firstLineup: typeof lineup = lineup) => {
    server.use(
      http.get("/api/teams/team-1", () =>
        HttpResponse.json({ ...team, lineups: [firstLineup, secondLineup] }),
      ),
      http.get("/api/teams/team-1/players", () =>
        HttpResponse.json(teamPlayers),
      ),
    );
  };

  let createBody: unknown;

  beforeEach(() => {
    createBody = undefined;
    setLineup();
    server.use(
      http.post("/api/games", async ({ request }) => {
        createBody = await request.json();
        return HttpResponse.json({ id: "game-1" });
      }),
    );
  });

  const openRoster = async () => {
    const user = userEvent.setup();
    render(
      <SwrIsolation>
        <ActionButton teamId="team-1" />
      </SwrIsolation>,
    );
    await user.click(screen.getByRole("button", { name: "新增比賽" }));
    const drawer = await screen.findByRole("dialog", { name: "新增比賽" });
    await openEditor(user, drawer, "出賽名單");
    return user;
  };

  it("sends the changed lineup and the same players, leaving the team lineup intact", async () => {
    const user = await openRoster();
    for (const player of [1, 2, 4]) {
      await user.click(
        screen.getByRole("button", { name: `移除 選手 ${player}` }),
      );
    }
    await user.click(screen.getByRole("button", { name: "加入 選手 5" }));
    expect(
      screen.queryByRole("button", { name: "移除 選手 1" }),
    ).not.toBeInTheDocument();
    await finish(user);
    await user.click(screen.getByRole("button", { name: "建立比賽" }));
    await waitFor(() =>
      expect(createBody).toMatchObject({
        teams: {
          home: {
            players: [
              { playerId: "p3", name: "選手 3", number: 3 },
              { playerId: "p5", name: "選手 5", number: 5 },
            ],
            lineup: {
              options: { liberoReplaceMode: 1, liberoReplacePosition: "MB" },
              starting: [{ id: null, position: "MB" }],
              liberos: [{ id: "p3" }],
              substitutes: [{ id: "p5" }],
            },
          },
        },
      }),
    );
    expect(lineup).toMatchObject({
      starting: [{ id: "p1" }],
      liberos: [{ id: "p2" }, { id: "p3" }],
      substitutes: [{ id: "p4" }],
    });
  });

  it("keeps the existing substitutes when a libero removal lowers the limit", async () => {
    const full = {
      ...lineup,
      substitutes: teamPlayers.slice(3, 9).map(({ id }) => ({ id })),
    };
    setLineup(full);
    const user = await openRoster();
    const add = () => screen.getByRole("button", { name: "加入 選手 10" });
    expect(add()).toHaveAttribute("aria-disabled", "true");
    expect(add()).toHaveAccessibleDescription("已達替補人數上限");
    await user.click(screen.getByRole("button", { name: "移除 選手 2" }));
    expect(add()).toHaveAttribute("aria-disabled", "true");
    for (const player of [4, 5, 6, 7, 8, 9]) {
      expect(
        screen.getByRole("button", { name: `移除 選手 ${player}` }),
      ).toBeVisible();
    }

    await user.click(screen.getByRole("button", { name: "移除 選手 4" }));
    expect(add()).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByRole("button", { name: "移除 選手 5" }));
    expect(add()).not.toHaveAttribute("aria-disabled");
  });

  it("does not add a player to a full roster", async () => {
    setLineup({
      ...lineup,
      substitutes: teamPlayers.slice(3, 9).map(({ id }) => ({ id })),
    });
    const user = await openRoster();
    await user.click(screen.getByRole("button", { name: "加入 選手 10" }));
    await user.click(screen.getByRole("heading", { name: "已加入" }));
    await finish(user);
    await user.click(screen.getByRole("button", { name: "建立比賽" }));
    await waitFor(() =>
      expect(createBody).toMatchObject({
        teams: {
          home: {
            lineup: {
              substitutes: teamPlayers.slice(3, 9).map(({ id }) => ({ id })),
            },
          },
        },
      }),
    );
  });

  it("switches an untouched lineup directly and asks before dropping local edits", async () => {
    const user = await openRoster();
    await user.click(screen.getByRole("radio", { name: "2" }));
    expect(screen.getByRole("radio", { name: "2" })).toBeChecked();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "1" }));
    await user.click(screen.getByRole("button", { name: "加入 選手 5" }));
    await user.click(screen.getByRole("radio", { name: "2" }));

    const question = await screen.findByRole("alertdialog", {
      name: "要改用陣容配置 2 嗎？",
    });
    expect(
      within(question).getByText("加入和移除的球員會還原。"),
    ).toBeVisible();
    await user.click(
      within(question).getByRole("button", { name: "繼續編輯" }),
    );
    expect(screen.getByRole("radio", { name: "1" })).toBeChecked();
    expect(screen.getByRole("button", { name: "移除 選手 5" })).toBeVisible();

    await user.click(screen.getByRole("radio", { name: "2" }));
    await user.click(screen.getByRole("button", { name: "改用此陣容" }));
    expect(screen.getByRole("radio", { name: "2" })).toBeChecked();
    expect(screen.getByRole("button", { name: "加入 選手 5" })).toBeVisible();
  });
});

describe("discarding a match draft", () => {
  beforeEach(() => {
    server.use(
      http.get("/api/teams/team-1/players", () =>
        HttpResponse.json([
          { id: "p1", name: "選手一", number: 4, status: "Joined" },
        ]),
      ),
    );
  });

  it.each([
    ["隊伍資訊", "對手名稱"],
    ["比賽名稱與日期", "比賽名稱"],
    ["場次與組別", "比賽場次"],
    ["時間地點", "城市"],
  ])(
    "asks before closing a changed %s editor, and keeps it when continuing",
    async (row, label) => {
      const { user, dialog } = await openDialog();
      const original = (
        await within(dialog).findByRole("button", { name: new RegExp(row) })
      ).textContent;
      const editor = await openEditor(user, dialog, row);
      const field = within(editor).getByLabelText(label);
      await user.type(field, "3");
      await user.click(within(editor).getByRole("button", { name: "取消" }));

      const question = await screen.findByRole("alertdialog", {
        name: "要捨棄這次修改嗎？",
      });
      await user.click(
        within(question).getByRole("button", { name: "繼續編輯" }),
      );
      expect(field).toHaveDisplayValue("3");
      await user.keyboard("{Escape}");
      await user.click(await screen.findByRole("button", { name: "捨棄修改" }));

      expect(
        await within(dialog).findByRole("button", { name: new RegExp(row) }),
      ).toHaveTextContent(original ?? "");
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    },
  );

  it("closes a clean editor and a reverted drawer without a question", async () => {
    const { user, dialog } = await openDialog();
    const editor = await openEditor(user, dialog, "隊伍資訊");
    const opponent = within(editor).getByLabelText("對手名稱");
    await user.type(opponent, "客隊");
    await user.clear(opponent);
    await user.click(within(editor).getByRole("button", { name: "取消" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    const changeName = async (value: string) => {
      const editor = await openEditor(user, dialog, "隊伍資訊");
      const opponent = within(editor).getByLabelText("對手名稱");
      await user.clear(opponent);
      if (value) await user.type(opponent, value);
      await finish(user);
    };

    await changeName("客隊");
    await changeName("");
    await user.click(within(dialog).getByRole("button", { name: "關閉" }));
    expect(
      screen.queryByRole("dialog", { name: "新增比賽" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("asks before discarding roster changes and keeps the editor open on Escape", async () => {
    const { user, dialog } = await openDialog();
    const roster = await openEditor(user, dialog, "出賽名單");
    await user.click(
      within(roster).getByRole("button", { name: "加入 選手一" }),
    );
    await user.keyboard("{Escape}");
    expect(
      await screen.findByRole("alertdialog", { name: "要捨棄這次修改嗎？" }),
    ).toBeVisible();
    await user.keyboard("{Escape}");
    expect(
      within(roster).getByRole("button", { name: "移除 選手一" }),
    ).toBeVisible();
    await finish(user);
    expect(
      within(dialog).getByRole("button", { name: "出賽名單 1 人" }),
    ).toBeVisible();
  });

  it("closes the format editor without a question and drops its local choice", async () => {
    const { user, dialog } = await openDialog();
    await openEditor(user, dialog, "賽制");
    await user.click(screen.getByRole("button", { name: "BO5" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: /賽制 BO3/ }),
    ).toBeVisible();
  });

  it("keeps the drawer question on Escape and clears the draft only when confirmed", async () => {
    const { user, dialog } = await openDialog();
    const editor = await openEditor(user, dialog, "隊伍資訊");
    await user.type(within(editor).getByLabelText("對手名稱"), "客隊");
    await finish(user);

    await user.click(within(dialog).getByRole("button", { name: "關閉" }));
    const question = await screen.findByRole("alertdialog", {
      name: "要捨棄尚未建立的比賽嗎？",
    });
    await user.keyboard("{Escape}");
    expect(question).toBeVisible();
    await user.click(
      within(question).getByRole("button", { name: "繼續編輯" }),
    );
    expect(
      within(dialog).getByRole("button", { name: /隊伍資訊.*客隊/ }),
    ).toBeVisible();

    await user.keyboard("{Escape}");
    await user.click(await screen.findByRole("button", { name: "捨棄比賽" }));
    expect(
      screen.queryByRole("dialog", { name: "新增比賽" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "新增比賽" }));
    expect(
      await screen.findByRole("button", {
        name: "隊伍資訊 我方 測試隊伍 對手",
      }),
    ).toBeVisible();
  });

  it("blocks editor and close actions until a creation request completes", async () => {
    const { promise, release } = deferred();
    server.use(
      http.post("/api/games", async () => {
        await promise;
        return HttpResponse.json({ id: "game-1" });
      }),
    );
    const { user, dialog } = await openDialog();
    await user.click(
      await within(dialog).findByRole("button", { name: "建立比賽" }),
    );

    expect(
      within(dialog).getByRole("button", { name: /隊伍資訊/ }),
    ).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "關閉" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(dialog).toBeVisible();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    release();
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "新增比賽" }),
      ).not.toBeInTheDocument(),
    );
  });
});
