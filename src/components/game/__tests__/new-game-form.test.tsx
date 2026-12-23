import { ActionButton } from "@/components/layout/nav/action-button";
import { Toaster } from "@/components/ui/toaster";
import { format } from "date-fns";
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

import { server } from "@test/support/msw/server";
import { SwrIsolation } from "@test/support/react/swr-isolation";

const mockRouterPush = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockRouterPush }),
}));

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

describe("ActionButton / NewGameForm home team name", () => {
  let createBody:
    | { info: { scoring: unknown }; teams: { home: { name: string } } }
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

  const openDialog = async () => {
    const user = userEvent.setup();
    render(
      <SwrIsolation>
        <ActionButton teamId="team-1" />
        <RevalidateTeam />
      </SwrIsolation>,
    );
    await user.click(screen.getByRole("button", { name: "新增賽事" }));
    const dialog = await screen.findByRole("dialog");
    return { user, dialog };
  };

  it("shows and submits the team name when the team was not cached before the dialog opened", async () => {
    const { user, dialog } = await openDialog();

    await user.click(await within(dialog).findByText("編輯資訊"));
    expect(await within(dialog).findByLabelText("我方名稱")).toHaveValue(
      "測試隊伍",
    );

    await user.click(within(dialog).getByRole("button", { name: "確認" }));
    await user.click(
      within(dialog).getByRole("button", { name: /創建賽事紀錄/ }),
    );
    await waitFor(() => expect(createBody?.teams.home.name).toBe("測試隊伍"));
  });

  it("keeps a home team name the user typed", async () => {
    const { user, dialog } = await openDialog();

    await user.click(await within(dialog).findByText("編輯資訊"));
    const field = await within(dialog).findByLabelText("我方名稱");
    await user.clear(field);
    await user.type(field, "自訂隊名");
    await user.click(within(dialog).getByRole("button", { name: "確認" }));
    await user.click(
      within(dialog).getByRole("button", { name: /創建賽事紀錄/ }),
    );

    await waitFor(() => expect(createBody?.teams.home.name).toBe("自訂隊名"));
  });

  it("opens the calendar from the field labelled as the match date", async () => {
    const { user, dialog } = await openDialog();
    await user.click(await within(dialog).findByText("編輯資訊"));

    await user.click(await within(dialog).findByLabelText("比賽日期"));

    expect(await screen.findByRole("grid")).toBeInTheDocument();
  });

  it("keeps the chosen format as a draft and creates the match with it", async () => {
    const { user, dialog } = await openDialog();
    await user.click(await within(dialog).findByText("編輯資訊"));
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
    await user.click(within(dialog).getByRole("button", { name: "確認" }));
    await user.click(
      within(dialog).getByRole("button", { name: /創建賽事紀錄/ }),
    );
    await waitFor(() =>
      expect(createBody?.info.scoring).toEqual({
        setCount: 5,
        targetScore: 21,
        decidingSetPoints: 15,
      }),
    );
  });

  it("does not reset form defaults on an unrelated render", async () => {
    jest.useFakeTimers({ doNotFake: ["nextTick"] });
    jest.setSystemTime(new Date(2026, 0, 1, 12));
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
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
      await user.click(screen.getByRole("button", { name: "新增賽事" }));
      const dialog = await screen.findByRole("dialog");
      await user.click(await within(dialog).findByText("編輯資訊"));

      const initialDate = format(new Date(2026, 0, 1), "PPP");
      const nextDate = format(new Date(2026, 0, 2), "PPP");
      const visibleDate = within(dialog).getByText(initialDate);
      jest.setSystemTime(new Date(2026, 0, 2, 12));
      fireEvent.click(screen.getByText("render 0"));

      expect(visibleDate).toBeInTheDocument();
      expect(within(dialog).queryByText(nextDate)).not.toBeInTheDocument();
    } finally {
      jest.useRealTimers();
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

      await user.click(await within(dialog).findByText("編輯資訊"));
      const field = await within(dialog).findByLabelText("我方名稱");
      await user.clear(field);
      await user.type(field, "自訂隊名");
      await renameTeamAndRevalidate();

      expect(field).toHaveValue("自訂隊名");
    });

    it("keeps another field the user is typing while the untouched home team name follows the rename", async () => {
      const { user, dialog } = await openDialog();

      await user.click(await within(dialog).findByText("編輯資訊"));
      const opponent = await within(dialog).findByLabelText("對手名稱");
      await user.type(opponent, "對手隊");
      await renameTeamAndRevalidate();

      await waitFor(() =>
        expect(within(dialog).getByLabelText("我方名稱")).toHaveValue("新隊名"),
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

    await user.click(screen.getByRole("button", { name: "新增賽事" }));

    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("測試隊伍")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("radio", { name: "2" }));
    expect(within(dialog).getByText("陣容配置 2")).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: /創建賽事紀錄/ }),
    );

    await waitFor(() =>
      expect(createBody).toMatchObject({
        teams: {
          home: {
            id: "team-1",
            lineup: secondLineup,
            players: [{ id: "p1", name: "選手一", number: 4 }],
          },
        },
      }),
    );
    await waitFor(() =>
      expect(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: /創建賽事紀錄/,
        }),
      ).toBeEnabled(),
    );

    expect(
      within(screen.getByRole("dialog")).getByText("陣容配置 2"),
    ).toBeInTheDocument();
    expect(mockRouterPush).not.toHaveBeenCalled();
  });

  it("returns focus to the submit button when the error message is closed", async () => {
    server.use(
      http.get("/api/teams/team-1/players", () => HttpResponse.json([])),
      http.post("/api/games", () => new HttpResponse(null, { status: 500 })),
    );
    const user = userEvent.setup();
    render(
      <SwrIsolation>
        <Toaster />
        <ActionButton teamId="team-1" />
      </SwrIsolation>,
    );
    await user.click(screen.getByRole("button", { name: "新增賽事" }));
    const submit = await screen.findByRole("button", { name: "創建賽事紀錄" });
    await user.click(submit);
    const message = await screen.findByRole("alertdialog");
    await waitFor(() => expect(submit).toBeEnabled());
    act(() => submit.blur());
    expect(document.body).toHaveFocus();

    await user.click(within(message).getByRole("button", { name: "關閉通知" }));

    await waitFor(() => expect(submit).toHaveFocus());
  });
});
