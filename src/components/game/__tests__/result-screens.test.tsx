import type { MatchResult, SetResult } from "@/entities/game";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import {
  createScoredGame,
  createScoredSet,
  type ScoredGame,
} from "@test/support/fixtures/scored-game";
import { rallyTo } from "@test/support/fixtures/rallies";
import { deferred } from "@test/support/gates";
import { server } from "@test/support/msw/server";
import {
  openRecordingPage,
  openOverviewPage,
  querySettingsSheet,
} from "@test/support/react/open-game-page";
import { act, screen, waitFor, within } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";

vi.mock("next/navigation", () => ({
  usePathname: () => "/game/game-1",
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}));

type User = ReturnType<typeof userEvent.setup>;

const ended = (
  set: ReturnType<typeof createScoredSet>,
  winner: SetResult["winner"],
  endedBy: SetResult["endedBy"] = "set",
) => ({ ...set, result: { winner, endedBy } });

const withMatch = (game: ScoredGame, result: MatchResult | null) => ({
  ...game,
  result,
});

const capture = (path: string, respond: () => Response | Promise<Response>) => {
  const puts: { expected: unknown; requested: unknown }[] = [];
  server.use(
    http.put(`/api/games/game-1${path}`, async ({ request }) => {
      puts.push((await request.json()) as (typeof puts)[number]);
      return respond();
    }),
  );
  return puts;
};

const done = () => screen.getByRole("button", { name: "完成" });
const confirmation = () => within(screen.getByRole("alertdialog"));
const press = (user: User, name: string | RegExp) =>
  user.click(screen.getByRole("button", { name }));

const openSettingsRow = async (user: User, row: RegExp) => {
  await press(user, "比賽設定");
  await user.click(await screen.findByRole("button", { name: row }));
};

beforeEach(() => localStorage.clear());

describe("ending a set", () => {
  it("preselects the leader, previews the choice and confirms before saving", async () => {
    const game = createScoredGame(createScoredSet(20, 15));
    const puts = capture("/sets/result", () =>
      HttpResponse.json(
        createScoredGame(ended(createScoredSet(20, 15), "home")),
      ),
    );
    const { user } = await openRecordingPage(game);
    await openSettingsRow(user, /^結束本局/);

    const opened = within(screen.getByRole("dialog", { name: "結束本局" }));
    expect(opened.getByRole("button", { name: "獲勝" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(opened.getByRole("status")).toHaveTextContent("預覽，尚未儲存");
    await user.click(done());
    expect(confirmation().getByText("儲存並結束第 1 局？")).toBeVisible();
    expect(puts).toHaveLength(0);
    await user.click(
      confirmation().getByRole("button", { name: "結束第 1 局" }),
    );

    await waitFor(() =>
      expect(puts).toEqual([
        { expected: { set: null, match: null }, requested: "home" },
      ]),
    );
  });

  it("preselects nothing and keeps 完成 disabled when the score is level", async () => {
    const { user } = await openRecordingPage(
      createScoredGame(createScoredSet(12, 12)),
    );
    await openSettingsRow(user, /^結束本局/);

    expect(done()).toBeDisabled();
    expect(screen.getByText("比分相同，請選擇勝負。")).toBeVisible();
    await press(user, "落敗");
    expect(done()).toBeEnabled();
  });

  it("asks before undoing and sends the empty result", async () => {
    const game = createScoredGame(ended(createScoredSet(12, 8), "home"));
    const puts = capture("/sets/result", () =>
      HttpResponse.json(createScoredGame(createScoredSet(12, 8))),
    );
    const { user } = await openRecordingPage(game);
    await openSettingsRow(user, /^本局結果/);

    await press(user, "恢復本局");
    expect(puts).toHaveLength(0);
    await user.click(
      confirmation().getByRole("button", { name: "恢復第 1 局" }),
    );

    await waitFor(() =>
      expect(puts.map((put) => put.requested)).toEqual([null]),
    );
  });

  it("adds nothing to the history when a set ended by hand is restored", async () => {
    const game = createScoredGame(ended(createScoredSet(12, 8), "home"));
    capture("/sets/result", () =>
      HttpResponse.json(createScoredGame(createScoredSet(12, 8))),
    );
    window.history.pushState({ page: "recording" }, "");
    const { user } = await openRecordingPage(game);
    await openSettingsRow(user, /^本局結果/);

    await press(user, "恢復本局");
    await user.click(
      confirmation().getByRole("button", { name: "恢復第 1 局" }),
    );

    await screen.findByRole("button", { name: /^比賽總覽/ });
    await waitFor(() =>
      expect(window.history.state).toEqual({ page: "recording" }),
    );
  });

  it("asks again with the current result when another device changed it", async () => {
    const theirs = createScoredGame(ended(createScoredSet(20, 15), "away"));
    const puts = capture("/sets/result", () =>
      puts.length === 1
        ? HttpResponse.json(
            {
              code: "CONFLICT",
              reason: "RESULT_CHANGED",
              current: {
                set: { winner: "away", endedBy: "set" },
                match: null,
              },
            },
            { status: 409 },
          )
        : HttpResponse.json(theirs),
    );
    const { user } = await openRecordingPage(
      createScoredGame(createScoredSet(20, 15)),
    );
    await openSettingsRow(user, /^結束本局/);
    server.use(http.get("/api/games/game-1", () => HttpResponse.json(theirs)));
    await user.click(done());
    await user.click(
      confirmation().getByRole("button", { name: "結束第 1 局" }),
    );

    expect(await screen.findByText("本局結果剛被其他人變更")).toBeVisible();
    expect(
      screen.getByText("目前是「落敗（手動）」。要改成你選的「獲勝」嗎？"),
    ).toBeVisible();
  });
});

describe("ending a match", () => {
  const game = () =>
    createScoredGame(
      createScoredSet(25, 20, { win: true }),
      createScoredSet(20, 15),
      createScoredSet(9, 9),
    );

  it("lists every unfinished set and waits for all of them", async () => {
    const puts = capture("/result", () => HttpResponse.json(game()));
    const { user } = await openOverviewPage(game());
    await openSettingsRow(user, /^結束比賽/);

    const opened = within(screen.getByRole("dialog", { name: "結束比賽" }));
    const second = within(opened.getByRole("group", { name: "第 2 局勝負" }));
    const third = within(opened.getByRole("group", { name: "第 3 局勝負" }));
    expect(second.getByRole("button", { name: "獲勝" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(done()).toBeDisabled();

    await user.click(third.getByRole("button", { name: "落敗" }));
    const match = within(opened.getByRole("group", { name: "比賽勝負" }));
    expect(match.getByRole("button", { name: "獲勝" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(done());
    await user.click(confirmation().getByRole("button", { name: "結束比賽" }));

    await waitFor(() =>
      expect(puts.map((put) => put.requested)).toEqual([
        {
          winner: "home",
          sets: [
            { setIndex: 1, winner: "home" },
            { setIndex: 2, winner: "away" },
          ],
        },
      ]),
    );
  });

  it("says nothing was saved and keeps the choices without a connection", async () => {
    capture("/result", () => HttpResponse.error());
    const { user } = await openOverviewPage(game());
    await openSettingsRow(user, /^結束比賽/);
    const third = within(screen.getByRole("group", { name: "第 3 局勝負" }));
    await user.click(third.getByRole("button", { name: "落敗" }));
    await press(user, "和局");
    await user.click(done());
    await user.click(confirmation().getByRole("button", { name: "結束比賽" }));

    expect(
      await screen.findAllByText(
        "結果尚未儲存，你的選擇還保留著。連上網路後再按一次完成即可。",
      ),
    ).not.toHaveLength(0);
    expect(screen.getByRole("button", { name: "和局" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("undoes a match ended by hand after asking", async () => {
    const over = withMatch(
      createScoredGame(
        ended(createScoredSet(20, 15), "home", "match"),
        createScoredSet(0, 0),
      ),
      { winner: "draw", endedBy: "manual" },
    );
    const puts = capture("/result", () => HttpResponse.json(over));
    const { user } = await openOverviewPage(over);
    await openSettingsRow(user, /^比賽結果/);

    const opened = within(screen.getByRole("dialog", { name: "比賽結果" }));
    expect(
      opened.getByText(
        "比賽會回到進行中，第 1 局也會一起恢復，從原本的比分繼續。",
      ),
    ).toBeVisible();
    await user.click(opened.getByRole("button", { name: "恢復比賽" }));
    await user.click(confirmation().getByRole("button", { name: "恢復比賽" }));

    await waitFor(() =>
      expect(puts.map((put) => put.requested)).toEqual([null]),
    );
  });
});

describe("a result that is not saved", () => {
  it.each([
    {
      button: "恢復本局",
      message: "結果尚未儲存。連上網路後，請再按一次「恢復本局」。",
      game: createScoredGame(ended(createScoredSet(12, 8), "home")),
      path: "/sets/result",
      open: openRecordingPage,
      row: /^本局結果/,
      confirm: "恢復第 1 局",
    },
    {
      button: "改回依比分判定",
      message: "結果尚未儲存。連上網路後，請再按一次「改回依比分判定」。",
      game: createScoredGame(ended(createScoredSet(25, 20), "away")),
      path: "/sets/result",
      open: openRecordingPage,
      row: /^本局結果/,
      confirm: "更改本局結果",
    },
    {
      button: "恢復比賽",
      message: "結果尚未儲存。連上網路後，請再按一次「恢復比賽」。",
      game: withMatch(createScoredGame(createScoredSet(20, 15)), {
        winner: "draw",
        endedBy: "manual",
      }),
      path: "/result",
      open: openOverviewPage,
      row: /^比賽結果/,
      confirm: "恢復比賽",
    },
    {
      button: "改回依局數判定",
      message: "結果尚未儲存。連上網路後，請再按一次「改回依局數判定」。",
      game: withMatch(
        createScoredGame(
          createScoredSet(25, 20, { win: true }),
          createScoredSet(25, 20, { win: true }),
          createScoredSet(25, 20, { win: true }),
        ),
        { winner: "away", endedBy: "manual" },
      ),
      path: "/result",
      open: openOverviewPage,
      row: /^比賽結果/,
      confirm: "更改比賽結果",
    },
  ])(
    "asks for $button again, which then sends it",
    async ({ button, message, game, path, open, row, confirm }) => {
      const puts = capture(path, () =>
        puts.length === 1 ? HttpResponse.error() : HttpResponse.json(game),
      );
      const { user } = await open(game);
      await openSettingsRow(user, row);
      const question = { name: /？$/ };
      const pressAndConfirm = async () => {
        await press(user, button);
        await user.click(
          within(screen.getByRole("alertdialog", question)).getByRole(
            "button",
            { name: confirm },
          ),
        );
      };

      await pressAndConfirm();
      expect(await screen.findAllByText(message)).not.toHaveLength(0);
      await waitFor(() =>
        expect(
          screen.queryByRole("alertdialog", question),
        ).not.toBeInTheDocument(),
      );
      await pressAndConfirm();

      await waitFor(() =>
        expect(puts.map((put) => put.requested)).toEqual([null, null]),
      );
    },
  );

  it("asks for 完成 when a chosen set winner is not saved", async () => {
    capture("/sets/result", () => HttpResponse.error());
    const { user } = await openRecordingPage(
      createScoredGame(createScoredSet(20, 15)),
    );
    await openSettingsRow(user, /^結束本局/);
    await user.click(done());
    await user.click(
      confirmation().getByRole("button", { name: "結束第 1 局" }),
    );

    expect(
      await screen.findAllByText(
        "結果尚未儲存，你的選擇還保留著。連上網路後再按一次完成即可。",
      ),
    ).not.toHaveLength(0);
  });

  it("does not ask to reconnect when the server refuses an undo", async () => {
    capture("/sets/result", () => new HttpResponse(null, { status: 500 }));
    const { user } = await openRecordingPage(
      createScoredGame(ended(createScoredSet(12, 8), "home")),
    );
    await openSettingsRow(user, /^本局結果/);
    await press(user, "恢復本局");
    await user.click(
      confirmation().getByRole("button", { name: "恢復第 1 局" }),
    );

    expect(await screen.findAllByRole("alertdialog")).not.toHaveLength(0);
    await waitFor(() =>
      expect(screen.queryByText("恢復第 1 局")).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(/連上網路後/)).not.toBeInTheDocument();
  });
});

describe("a rally that has not been sent", () => {
  it("is not taken for a result the server holds", async () => {
    const stored = createScoredGame(createScoredSet(24, 20));
    const puts = capture("/result", () => HttpResponse.json(stored));
    const { user, store } = await openOverviewPage(stored);
    act(() => {
      store.dispatch(
        pendingWritesActions.enqueued({
          gameId: "game-1",
          setIndex: 0,
          entry: { ...rallyTo(25, 20), at: "2026-12-23T00:00:00.000Z" },
          isEdit: false,
        } as never),
      );
    });

    await openSettingsRow(user, /^結束比賽/);
    await user.click(done());
    await user.click(confirmation().getByRole("button", { name: "結束比賽" }));

    await waitFor(() =>
      expect(puts.map((put) => put.expected)).toEqual([
        { sets: [null], match: null },
      ]),
    );
    expect(puts[0]!.requested).toEqual({
      winner: "home",
      sets: [{ setIndex: 0, winner: "home" }],
    });
  });
});

describe("a set that gained rallies after the match screen opened", () => {
  it("lists it, keeps the choices and waits for its result", async () => {
    const first = createScoredSet(25, 20, { win: true });
    const opened = createScoredGame(first, {
      ...createScoredSet(0, 0),
      entries: [],
    });
    const theirs = createScoredGame(first, createScoredSet(4, 4));
    const puts = capture("/result", () =>
      puts.length === 1
        ? HttpResponse.json(
            { code: "CONFLICT", reason: "UNLISTED_SET" },
            { status: 409 },
          )
        : HttpResponse.json(theirs),
    );
    const { user } = await openOverviewPage(opened);
    await openSettingsRow(user, /^結束比賽/);
    server.use(http.get("/api/games/game-1", () => HttpResponse.json(theirs)));
    await user.click(done());
    await user.click(confirmation().getByRole("button", { name: "結束比賽" }));

    const added = within(
      await screen.findByRole("group", { name: "第 2 局勝負" }),
    );
    expect(screen.getAllByText("還有未結束的局")[0]).toBeVisible();
    expect(done()).toBeDisabled();

    await user.click(added.getByRole("button", { name: "落敗" }));
    expect(
      within(screen.getByRole("group", { name: "比賽勝負" })).getByRole(
        "button",
        { name: "獲勝" },
      ),
    ).toHaveAttribute("aria-pressed", "true");
    await user.click(done());
    await user.click(
      screen.getAllByRole("button", { name: "結束比賽" }).at(-1)!,
    );

    await waitFor(() => expect(puts).toHaveLength(2));
    expect(puts[1]!.requested).toEqual({
      winner: "home",
      sets: [{ setIndex: 1, winner: "away" }],
    });
  });
});

describe("a match result another device changed", () => {
  it("still sends the recorder's own choice", async () => {
    const opened = createScoredGame(createScoredSet(25, 20, { win: true }));
    const theirs = withMatch(opened, { winner: "away", endedBy: "manual" });
    const puts = capture("/result", () =>
      puts.length === 1
        ? HttpResponse.json(
            { code: "CONFLICT", reason: "RESULT_CHANGED", current: null },
            { status: 409 },
          )
        : HttpResponse.json(theirs),
    );
    const { user } = await openOverviewPage(opened);
    await openSettingsRow(user, /^結束比賽/);
    server.use(http.get("/api/games/game-1", () => HttpResponse.json(theirs)));
    await user.click(done());
    await user.click(confirmation().getByRole("button", { name: "結束比賽" }));

    await user.click(await screen.findByRole("button", { name: "改成我選的" }));
    await user.click(
      confirmation().getByRole("button", { name: "更改比賽結果" }),
    );

    await waitFor(() => expect(puts).toHaveLength(2));
    expect(puts[1]).toMatchObject({
      expected: { match: { winner: "away", endedBy: "manual" } },
      requested: { winner: "home" },
    });
  });

  it("keeps the recorder's set winner when the other device ended that set", async () => {
    const opened = createScoredGame(createScoredSet(12, 8));
    const theirs = withMatch(
      createScoredGame(ended(createScoredSet(12, 8), "away", "match")),
      { winner: "away", endedBy: "manual" },
    );
    const puts = capture("/result", () =>
      puts.length === 1
        ? HttpResponse.json(
            { code: "CONFLICT", reason: "RESULT_CHANGED", current: null },
            { status: 409 },
          )
        : HttpResponse.json(theirs),
    );
    const { user } = await openOverviewPage(opened);
    await openSettingsRow(user, /^結束比賽/);
    server.use(http.get("/api/games/game-1", () => HttpResponse.json(theirs)));
    await user.click(done());
    await user.click(confirmation().getByRole("button", { name: "結束比賽" }));

    await user.click(await screen.findByRole("button", { name: "改成我選的" }));
    await user.click(
      confirmation().getByRole("button", { name: "更改比賽結果" }),
    );

    await waitFor(() => expect(puts).toHaveLength(2));
    expect(puts[1]!.requested).toEqual({
      winner: "home",
      sets: [{ setIndex: 0, winner: "home" }],
    });
  });

  it("previews a choice that nothing has saved yet", async () => {
    const { user } = await openOverviewPage(
      createScoredGame(createScoredSet(25, 20, { win: true })),
    );
    await openSettingsRow(user, /^結束比賽/);

    expect(
      within(screen.getByRole("dialog", { name: "結束比賽" })).getByRole(
        "status",
      ),
    ).toHaveTextContent("預覽，尚未儲存");
  });
});

describe("the recording page", () => {
  const manual = { winner: "home", endedBy: "manual" } as const;
  const RECORDED = createScoredSet(20, 15);
  const EMPTY = createScoredSet(0, 0);

  it.each([
    [
      "結束本局",
      "/sets/result",
      /^結束本局/,
      "結束第 1 局",
      RECORDED,
      createScoredGame(ended(RECORDED, "home")),
    ],
    [
      "結束比賽",
      "/result",
      /^結束比賽/,
      "結束比賽",
      RECORDED,
      withMatch(createScoredGame(ended(RECORDED, "home", "match")), manual),
    ],
    [
      "結束比賽 before the first rally",
      "/result",
      /^結束比賽/,
      "結束比賽",
      EMPTY,
      withMatch(createScoredGame(EMPTY), { ...manual, winner: "draw" }),
    ],
  ])(
    "closes the settings and shows the between-sets screen after %s",
    async (_name, path, row, action, set, saved) => {
      capture(path, () => HttpResponse.json(saved));
      const { user } = await openRecordingPage(createScoredGame(set));
      await openSettingsRow(user, row);
      await user.click(done());
      await user.click(confirmation().getByRole("button", { name: action }));

      await waitFor(() => expect(querySettingsSheet()).not.toBeInTheDocument());
      expect(screen.getByRole("button", { name: "新的一局" })).toBeVisible();
    },
  );

  it("keeps the question of 結束比賽 busy while it is saved", async () => {
    const gate = deferred();
    capture("/result", async () => {
      await gate.promise;
      return HttpResponse.json(
        withMatch(createScoredGame(ended(RECORDED, "home", "match")), manual),
      );
    });
    const { user } = await openRecordingPage(createScoredGame(RECORDED));
    await openSettingsRow(user, /^結束比賽/);
    await user.click(done());
    await user.click(confirmation().getByRole("button", { name: "結束比賽" }));

    expect(
      await confirmation().findByRole("button", { name: "儲存中" }),
    ).toBeDisabled();
    expect(confirmation().getByRole("button", { name: "取消" })).toBeDisabled();
    gate.release();
    await waitFor(() => expect(querySettingsSheet()).not.toBeInTheDocument());
  });

  it("closes the settings and goes on recording after 恢復比賽 opens its set", async () => {
    capture("/result", () => HttpResponse.json(createScoredGame(RECORDED)));
    const { user } = await openRecordingPage(
      withMatch(createScoredGame(ended(RECORDED, "home", "match")), manual),
    );
    await openSettingsRow(user, /^比賽結果/);
    await press(user, "恢復比賽");
    await user.click(confirmation().getByRole("button", { name: "恢復比賽" }));

    await waitFor(() => expect(querySettingsSheet()).not.toBeInTheDocument());
    expect(screen.getByTestId("recording-controls")).toBeInTheDocument();
  });

  it("keeps the settings open when the match goes on and the set stays over", async () => {
    const game = createScoredGame(
      createScoredSet(25, 10, { win: true }),
      createScoredSet(25, 20, { win: true }),
    );
    const bestOfThree = {
      ...withMatch(game, { winner: "home", endedBy: "score" }),
      info: { ...game.info, format: { ...game.info.format, maxSets: 3 } },
    };
    capture("/sets/result", () =>
      HttpResponse.json({
        ...withMatch(bestOfThree, null),
        sets: [game.sets[0]!, ended(game.sets[1]!, "away")],
      }),
    );
    const { user } = await openRecordingPage(bestOfThree, 1);
    await openSettingsRow(user, /^本局結果/);
    await press(user, "落敗");
    await user.click(done());
    await user.click(
      confirmation().getByRole("button", { name: "更改本局結果" }),
    );

    expect(await screen.findByText("已儲存")).toBeVisible();
    expect(querySettingsSheet()).toBeVisible();
    expect(screen.getByRole("button", { name: /^結束比賽/ })).toBeVisible();
  });

  it("keeps the settings open when 恢復比賽 opens only another set", async () => {
    const finished = createScoredSet(25, 10, { win: true });
    capture("/result", () =>
      HttpResponse.json(createScoredGame(finished, RECORDED)),
    );
    const { user } = await openRecordingPage(
      withMatch(
        createScoredGame(finished, ended(RECORDED, "home", "match")),
        manual,
      ),
    );
    await openSettingsRow(user, /^比賽結果/);
    await press(user, "恢復比賽");
    await user.click(confirmation().getByRole("button", { name: "恢復比賽" }));

    expect(await screen.findByText("已儲存")).toBeVisible();
    expect(querySettingsSheet()).toBeVisible();
  });

  it.each([
    ["本局結果", "/sets/result", /^本局結果/],
    ["比賽結果", "/result", /^比賽結果/],
  ])(
    "closes %s without a request when 完成 changes nothing",
    async (name, path, row) => {
      const over = withMatch(
        createScoredGame(ended(RECORDED, "home", "match")),
        manual,
      );
      const puts = capture(path, () => HttpResponse.json(over));
      const { user } = await openRecordingPage(over);
      await openSettingsRow(user, row);
      await user.click(done());

      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name })).not.toBeInTheDocument(),
      );
      expect(querySettingsSheet()).toBeVisible();
      expect(screen.queryByText("已儲存")).not.toBeInTheDocument();
      expect(puts).toHaveLength(0);
    },
  );

  it("leaves recording for a set ended by hand", async () => {
    await openRecordingPage(
      createScoredGame(ended(createScoredSet(12, 8), "home")),
    );

    expect(screen.queryByTestId("recording-controls")).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("leaves recording for a match ended by hand", async () => {
    await openRecordingPage(
      withMatch(createScoredGame(createScoredSet(3, 1)), {
        winner: "draw",
        endedBy: "manual",
      }),
    );

    expect(screen.queryByTestId("recording-controls")).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "結束比賽" }),
    ).not.toBeInTheDocument();
  });
});

describe("adding a set", () => {
  it("asks again when another device decided the match meanwhile", async () => {
    const posts: unknown[] = [];
    const theirs = createScoredGame(
      createScoredSet(25, 8, { win: true }),
      createScoredSet(25, 9, { win: true }),
    );
    server.use(
      http.post("/api/games/game-1/sets", async ({ request }) => {
        posts.push(
          ((await request.json()) as { confirmed: unknown }).confirmed,
        );
        return HttpResponse.json(
          { code: "CONFLICT", reason: "RESULT_CHANGED", current: null },
          { status: 409 },
        );
      }),
    );
    const { user } = await openOverviewPage(
      createScoredGame(
        createScoredSet(25, 8, { win: true }),
        createScoredSet(12, 9),
      ),
    );
    await press(user, "新增一局");
    await user.click(
      confirmation().getByRole("button", { name: "新增第 3 局" }),
    );
    server.use(http.get("/api/games/game-1", () => HttpResponse.json(theirs)));
    await press(user, "開始新一局");

    expect(
      await screen.findByRole("alertdialog", {
        name: /^比賽已經分出勝負（ ?2：0 ?），還要新增第 3 局嗎？$/,
      }),
    ).toBeVisible();
    expect(posts).toEqual([{ maxSets: 3, result: null }]);
  });
});

describe("the list of sets", () => {
  it("says which set ended early", async () => {
    await openOverviewPage(
      createScoredGame(
        ended(createScoredSet(12, 8), "home"),
        createScoredSet(25, 8, { win: true }),
      ),
    );

    expect(
      screen.getByRole("button", {
        name: /^第 1 局 (獲勝|落敗|已結束|進行中)/,
      }),
    ).toHaveTextContent("提前結束");
    expect(
      screen.getByRole("button", {
        name: /^第 2 局 (獲勝|落敗|已結束|進行中)/,
      }),
    ).not.toHaveTextContent("提前結束");
  });
});
