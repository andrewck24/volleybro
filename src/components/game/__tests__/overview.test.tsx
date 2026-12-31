import { deferred } from "@test/support/gates";
import { answerEntries, type EntryPut } from "@test/support/msw/entries";
import {
  createScoredGame,
  createScoredSet,
} from "@test/support/fixtures/scored-game";
import { exhaustPendingWriteRetries } from "@test/support/pending-writes";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import { openOverviewPage } from "@test/support/react/open-game-page";
import { button, move, tap } from "@test/support/react/record-rally";
import { server } from "@test/support/msw/server";
import { Toaster } from "@/components/ui/toaster";
import { writeKey } from "@/lib/features/game/pending-writes";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";

type User = ReturnType<typeof userEvent.setup>;

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/game/game-1",
  useRouter: () => ({ push }),
}));

it("shows the empty score card, with no statistics or end action", async () => {
  const game = createScoredGame();
  game.info.format.maxSets = null;
  await openOverviewPage(game);

  const scoreCard = within(screen.getByRole("region", { name: "比賽比分" }));
  expect(scoreCard.getByText("還沒有任何紀錄")).toBeVisible();
  expect(scoreCard.getByText("新增一局以開始記錄")).toBeVisible();
  expect(scoreCard.getByRole("button", { name: "新增一局" })).toBeVisible();
  expect(screen.queryByText("全場數據")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "結束比賽" }),
  ).not.toBeInTheDocument();
});

it("opens a live set and places the end action on the score card only for an unlimited match", async () => {
  const game = createScoredGame(
    createScoredSet(25, 10, { win: true }),
    createScoredSet(13, 9),
  );
  game.info.format.maxSets = null;
  const { user } = await openOverviewPage(game);

  const row = screen.getByRole("button", { name: /第 2 局.*進行中.*13：9/ });
  const scoreCard = within(screen.getByRole("region", { name: "比賽比分" }));
  expect(scoreCard.getByRole("button", { name: "結束比賽" })).toBeVisible();
  expect(scoreCard.getByRole("button", { name: "新增一局" })).toBeVisible();
  expect(screen.getByText("全場數據")).toBeVisible();
  row.focus();
  await user.keyboard("{Enter}");
  expect(push).toHaveBeenCalledWith("/game/game-1/sets/1/entry");
});

it("keeps 結束比賽 of the score card busy while it is saved, then closes it", async () => {
  const set = createScoredSet(13, 9);
  const game = createScoredGame(set);
  game.info.format.maxSets = null;
  const gate = deferred();
  server.use(
    http.put("/api/games/game-1/result", async () => {
      await gate.promise;
      return HttpResponse.json({
        ...game,
        result: { winner: "home", endedBy: "manual" },
        sets: [{ ...set, result: { winner: "home", endedBy: "match" } }],
      });
    }),
  );
  const { user } = await openOverviewPage(game);
  await user.click(screen.getByRole("button", { name: "結束比賽" }));
  await user.click(await screen.findByRole("button", { name: "完成" }));
  const question = screen.getByRole("alertdialog");
  await user.click(within(question).getByRole("button", { name: "結束比賽" }));

  expect(
    await within(question).findByRole("button", { name: "儲存中" }),
  ).toBeDisabled();
  gate.release();
  await waitFor(() => expect(question).not.toBeInTheDocument());
  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: /比賽/ }),
    ).not.toBeInTheDocument(),
  );
});

it("saves the format from settings before the first set", async () => {
  const game = createScoredGame();
  const requested = { maxSets: 5, targetScore: 25, decidingSetTargetScore: 15 };
  const writes: unknown[] = [];
  server.use(
    http.put("/api/games/game-1/format", async ({ request }) => {
      writes.push(await request.json());
      return HttpResponse.json({
        ...game,
        info: { ...game.info, format: requested },
      });
    }),
  );
  const { user } = await openOverviewPage(game);

  expect(
    screen.queryByRole("button", { name: "結束比賽" }),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "比賽設定" }));
  const settings = within(screen.getByRole("dialog", { name: "比賽設定" }));
  expect(settings.getByRole("button", { name: /^結束比賽/ })).toBeVisible();
  await user.click(settings.getByRole("button", { name: /^賽制/ }));
  await user.click(screen.getByRole("button", { name: "BO5" }));
  await user.click(screen.getByRole("button", { name: "完成" }));

  expect(
    await settings.findByRole("button", { name: /^賽制 BO5/ }),
  ).toBeVisible();
  expect(writes).toEqual([expect.objectContaining({ requested })]);
});

it("stays on the overview when 恢復比賽 in the match settings opens a set", async () => {
  const over = {
    ...createScoredGame({
      ...createScoredSet(20, 15),
      result: { winner: "home", endedBy: "match" },
    }),
    result: { winner: "home", endedBy: "manual" } as const,
  };
  server.use(
    http.put("/api/games/game-1/result", () =>
      HttpResponse.json(createScoredGame(createScoredSet(20, 15))),
    ),
  );
  const { user } = await openOverviewPage(over);
  push.mockClear();
  await user.click(screen.getByRole("button", { name: "比賽設定" }));
  await user.click(await screen.findByRole("button", { name: /^比賽結果/ }));
  await user.click(screen.getByRole("button", { name: "恢復比賽" }));
  await user.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "恢復比賽",
    }),
  );

  expect(await screen.findByText("已儲存")).toBeVisible();
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );
  expect(
    screen.queryByRole("dialog", { name: "比賽結果" }),
  ).not.toBeInTheDocument();
  expect(push).not.toHaveBeenCalled();
});

describe("changing the settings of a finished set", () => {
  afterEach(() => vi.restoreAllMocks());

  const byHand = { winner: "home", endedBy: "set" } as const;
  const matchOf = (
    set: ReturnType<typeof createScoredSet>,
    result: ReturnType<typeof createScoredGame>["result"] = null,
  ) => ({ ...createScoredGame(set), result });
  const raise = async (user: User) => {
    await user.click(await screen.findByRole("button", { name: /^目標分數/ }));
    await user.click(screen.getByRole("button", { name: "25 分" }));
    await user.click(screen.getByRole("button", { name: "完成" }));
  };
  const RAISED_TARGET = {
    game: () =>
      matchOf(createScoredSet(21, 10, { targetScore: 21, win: true })),
    path: "/sets/target",
    change: raise,
    editor: "第 1 局目標分數",
    action: "恢復第 1 局",
  };
  const RAISED_TARGET_IN_HAND_ENDED_MATCH = {
    ...RAISED_TARGET,
    game: () =>
      matchOf(createScoredSet(21, 10, { targetScore: 21, win: true }), {
        winner: "home",
        endedBy: "manual",
      }),
    action: "恢復比賽",
  };
  const RAISED_TARGET_OF_A_SET_ENDED_WITH_THE_MATCH = {
    ...RAISED_TARGET,
    game: () =>
      matchOf(
        {
          ...createScoredSet(12, 10, { targetScore: 21 }),
          result: { winner: "home", endedBy: "match" },
        },
        { winner: "home", endedBy: "manual" },
      ),
    action: "恢復比賽",
  };
  const RAISED_TARGET_OF_A_SET_ENDED_BY_HAND = {
    ...RAISED_TARGET,
    game: () =>
      matchOf({
        ...createScoredSet(12, 10, { targetScore: 21 }),
        result: byHand,
      }),
  };
  const RAISED_TARGET_BESIDE_THE_LINEUP = {
    ...RAISED_TARGET,
    change: async (user: User) => {
      await user.click(
        screen.getByRole("button", { name: /^先發陣容與發球權/ }),
      );
      await raise(user);
    },
  };
  const UNDONE_RESULT = {
    game: () => matchOf({ ...createScoredSet(12, 8), result: byHand }),
    path: "/sets/result",
    change: async (user: User) => {
      await user.click(
        await screen.findByRole("button", { name: /^本局結果/ }),
      );
      await user.click(screen.getByRole("button", { name: "恢復本局" }));
    },
    editor: "本局結果",
    action: "恢復第 1 局",
  };
  const CHANGED_WINNER = {
    ...UNDONE_RESULT,
    change: async (user: User) => {
      await user.click(
        await screen.findByRole("button", { name: /^本局結果/ }),
      );
      await user.click(screen.getByRole("button", { name: "落敗" }));
      await user.click(screen.getByRole("button", { name: "完成" }));
    },
    action: "更改本局結果",
  };

  type Case = typeof RAISED_TARGET;

  const confirmChange = async (
    { game, path, change, action }: Case,
    respond: () => Response | Promise<Response>,
  ) => {
    let puts = 0;
    server.use(
      http.put(`/api/games/game-1${path}`, () => {
        puts += 1;
        return respond();
      }),
    );
    const { user, rerender } = await openOverviewPage(game());
    push.mockClear();
    await user.click(screen.getByRole("button", { name: /^第 1 局 獲勝/ }));
    await user.click(await screen.findByRole("tab", { name: "本局設定" }));
    await change(user);
    const question = await screen.findByRole("alertdialog", {
      name: `儲存並${action}？`,
    });
    await user.click(within(question).getByRole("button", { name: action }));
    return { user, question, rerender, sent: () => puts };
  };
  const reopened = (game: ReturnType<Case["game"]>) =>
    HttpResponse.json({
      ...game,
      result: null,
      sets: [{ ...game.sets[0]!, targetScore: 25, result: null }],
    });

  it.each([
    ["a raised target", RAISED_TARGET],
    ["a raised target beside the lineup", RAISED_TARGET_BESIDE_THE_LINEUP],
    [
      "a raised target in a match ended by hand",
      RAISED_TARGET_IN_HAND_ENDED_MATCH,
    ],
    [
      "a raised target of a set that ended with the match",
      RAISED_TARGET_OF_A_SET_ENDED_WITH_THE_MATCH,
    ],
    [
      "a raised target of a set ended by hand",
      RAISED_TARGET_OF_A_SET_ENDED_BY_HAND,
    ],
    ["恢復本局", UNDONE_RESULT],
  ])(
    "keeps the question busy until the recording page opens after %s",
    async (_name, changed) => {
      const gate = deferred();
      const { user, question } = await confirmChange(changed, async () => {
        await gate.promise;
        return reopened(changed.game());
      });

      const busy = await within(question).findByRole("button", {
        name: "恢復中",
      });
      expect(busy).toBeDisabled();
      expect(
        within(question).getByRole("button", { name: "取消" }),
      ).toBeDisabled();
      await user.keyboard("{Escape}");
      expect(question).toBeVisible();
      expect(push).not.toHaveBeenCalled();

      gate.release();

      await waitFor(() =>
        expect(push).toHaveBeenCalledWith("/game/game-1/sets/0/entry"),
      );
      expect(question).toBeVisible();
      expect(question).toHaveAccessibleName(`儲存並${changed.action}？`);
      expect(busy).toBeDisabled();
      expect(busy).toHaveAccessibleName("恢復中");
    },
  );

  it("stays on the overview when only the winner changes", async () => {
    await confirmChange(CHANGED_WINNER, () =>
      HttpResponse.json(
        matchOf({
          ...createScoredSet(12, 8),
          result: { winner: "away", endedBy: "set" },
        }),
      ),
    );

    expect(await screen.findByText("已儲存")).toBeVisible();
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("dialog", { name: "本局結果" }),
    ).not.toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  const refused = () => HttpResponse.json({ code: "UNKNOWN" }, { status: 500 });
  const lost = () => HttpResponse.error();
  it.each([
    ["a refused target", RAISED_TARGET, refused],
    ["a target without a connection", RAISED_TARGET, lost],
    ["a refused 恢復本局", UNDONE_RESULT, refused],
    ["恢復本局 without a connection", UNDONE_RESULT, lost],
  ])(
    "keeps the editor open and opens nothing after %s",
    async (_name, changed, answer) => {
      const { question } = await confirmChange(changed, answer);

      await waitFor(() => expect(question).not.toBeInTheDocument());
      expect(await screen.findByRole("alert")).toBeVisible();
      expect(
        screen.getByRole("dialog", { name: changed.editor }),
      ).toBeVisible();
      expect(screen.getByRole("button", { name: "完成" })).toBeEnabled();
      expect(push).not.toHaveBeenCalled();
    },
  );

  it("asks about the target of another person and opens nothing", async () => {
    await confirmChange(RAISED_TARGET, () =>
      HttpResponse.json(
        { code: "CONFLICT", reason: "TARGET_SCORE_CHANGED", current: 15 },
        { status: 409 },
      ),
    );

    expect(
      await screen.findByRole("alertdialog", {
        name: "目標分數剛被其他人變更",
      }),
    ).toBeVisible();
    expect(push).not.toHaveBeenCalled();
  });

  it("shows a match ended by hand as the server holds it when another person changed the target", async () => {
    await confirmChange(RAISED_TARGET_IN_HAND_ENDED_MATCH, () => {
      const game = RAISED_TARGET_IN_HAND_ENDED_MATCH.game();
      const set = { ...game.sets[0]!, targetScore: 30, result: null };
      server.use(
        http.get("/api/games/game-1", () =>
          HttpResponse.json({ ...game, sets: [set] }),
        ),
      );
      return HttpResponse.json(
        { code: "CONFLICT", reason: "TARGET_SCORE_CHANGED", current: 30 },
        { status: 409 },
      );
    });

    expect(
      await screen.findByRole("button", {
        name: /^第 1 局 已結束/,
        hidden: true,
      }),
    ).toBeInTheDocument();
  });

  it("shows a set ended by hand as the server holds it when another person changed the target", async () => {
    const changed = RAISED_TARGET_OF_A_SET_ENDED_BY_HAND;
    await confirmChange(changed, () => {
      const game = changed.game();
      const set = { ...game.sets[0]!, targetScore: 23 };
      server.use(
        http.get("/api/games/game-1", () =>
          HttpResponse.json({ ...game, sets: [set] }),
        ),
      );
      return HttpResponse.json(
        { code: "CONFLICT", reason: "TARGET_SCORE_CHANGED", current: 23 },
        { status: 409 },
      );
    });

    await screen.findByRole("alertdialog", {
      name: "目標分數剛被其他人變更",
    });
    expect(
      await screen.findByRole("button", {
        name: /^第 1 局 獲勝/,
        hidden: true,
      }),
    ).toBeInTheDocument();
  });

  it.each<[string, (rerender: (ui: null) => void) => void]>([
    ["the recorder has left the page", (rerender) => rerender(null)],
    [
      "only the window of the set has closed",
      () =>
        fireEvent(
          window,
          new PageTransitionEvent("pageshow", { persisted: true }),
        ),
    ],
  ])("opens nothing when %s during the save", async (_name, leave) => {
    const gate = deferred();
    const answered = vi.fn();
    const { rerender, sent } = await confirmChange(RAISED_TARGET, async () => {
      await gate.promise;
      setTimeout(answered);
      return reopened(RAISED_TARGET.game());
    });
    await waitFor(() => expect(sent()).toBe(1));

    leave(rerender);
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    gate.release();

    await waitFor(() => expect(answered).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(push).not.toHaveBeenCalled();
  });
});

describe("giving the last rally of a finished set to the other side", () => {
  afterEach(() => vi.restoreAllMocks());

  const recordingPage = (setIndex: number) =>
    `/game/game-1/sets/${setIndex}/entry`;
  const slowly = { timeout: 5000 };
  const saved = (put: EntryPut) => HttpResponse.json({ entries: put.body });

  const matchOf = (
    sets: Parameters<typeof createScoredGame>,
    result: ReturnType<typeof createScoredGame>["result"] = null,
  ) => {
    const scored = createScoredGame(...sets);
    return {
      ...scored,
      info: { ...scored.info, format: { ...scored.info.format, maxSets: 3 } },
      result,
    };
  };
  const closeSet = () => createScoredSet(2, 0, { targetScore: 2, win: true });
  const FIRST_SET = {
    game: () => matchOf([closeSet(), createScoredSet(15, 10)]),
    setIndex: 0,
    action: "恢復第 1 局",
  };
  const LAST_SET = {
    game: () =>
      matchOf([createScoredSet(25, 10, { win: true }), closeSet()], {
        winner: "home",
        endedBy: "score",
      }),
    setIndex: 1,
    action: "恢復比賽",
  };
  const HAND_ENDED_MATCH = {
    game: () => matchOf([closeSet()], { winner: "home", endedBy: "manual" }),
    setIndex: 0,
    action: "恢復比賽",
  };

  const openEditor = async ({
    user,
  }: Pick<Awaited<ReturnType<typeof openOverviewPage>>, "user">) => {
    await user.click(
      await screen.findByText("2", { selector: "[data-score-badge]" }),
    );
    return screen.findByRole("dialog", { name: "編輯逐球紀錄" });
  };

  const openLastRally = async (
    { game, setIndex }: typeof FIRST_SET,
    respond: Parameters<typeof answerEntries>[0],
  ) => {
    const puts = answerEntries(respond);
    const { user, store, rerender } = await openOverviewPage(game());
    const leavePage = () =>
      rerender(
        <>
          {null}
          <PendingWritesOwner>
            {null}
            <Toaster />
          </PendingWritesOwner>
        </>,
      );
    push.mockClear();
    await user.click(
      screen.getByRole("button", {
        name: new RegExp(`^第 ${setIndex + 1} 局 獲勝`),
      }),
    );
    const editor = await openEditor({ user });
    await tap("我方得失分紀錄");
    return { puts, user, editor, store, leavePage };
  };

  type Opened = Awaited<ReturnType<typeof openLastRally>>;

  const sendAndConfirm = async (
    { user, editor }: Pick<Opened, "user" | "editor">,
    action = FIRST_SET.action,
  ) => {
    await user.click(within(editor).getByTestId("preview-trigger"));
    const question = await screen.findByRole("alertdialog", {
      name: `儲存並${action}？`,
    });
    await user.click(within(question).getByRole("button", { name: action }));
    return question;
  };

  const confirmReopening = async (
    respond: Parameters<typeof answerEntries>[0],
    edited = FIRST_SET,
  ) => {
    const opened = await openLastRally(edited, respond);
    await move("loss", "攻擊");
    await tap("對方攔網");
    const question = await sendAndConfirm(opened, edited.action);
    return { ...opened, question };
  };

  it.each([
    ["the set", FIRST_SET],
    ["the set and the match", LAST_SET],
    ["the set and a match ended by hand", HAND_ENDED_MATCH],
  ])(
    "keeps the question busy until the write that reopens %s is saved, then opens the recording page of that set",
    async (_name, edited) => {
      const gate = deferred();
      const { user, question } = await confirmReopening(async (put) => {
        await gate.promise;
        return saved(put);
      }, edited);

      const busy = within(question).getByRole("button", { name: "恢復中" });
      expect(busy).toBeDisabled();
      expect(busy).toHaveAttribute("aria-busy", "true");
      expect(
        within(question).getByRole("button", { name: "取消" }),
      ).toBeDisabled();
      await user.keyboard("{Escape}");
      expect(question).toBeVisible();
      expect(push).not.toHaveBeenCalled();

      gate.release();

      await waitFor(() =>
        expect(push).toHaveBeenCalledWith(recordingPage(edited.setIndex)),
      );
      expect(question).toBeVisible();
      expect(busy).toBeDisabled();
    },
  );

  const unavailable = () =>
    HttpResponse.json({ code: "UNKNOWN" }, { status: 503 });
  const refusal = () =>
    HttpResponse.json(
      { code: "VALIDATION", reason: "ENTRY_WINNER_CHANGED" },
      { status: 400 },
    );
  const goOffline = () =>
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const findNotice = () =>
    screen.findByRole("alertdialog", { name: "尚未儲存" }, slowly);
  const goBack = async () =>
    act(() => void window.dispatchEvent(new PopStateEvent("popstate")));
  const queryGivingUp = () =>
    screen.queryByRole("alertdialog", { name: "要捨棄這次修改嗎？" });
  const chooseOriginalSide = async () => {
    await tap("我方得失分紀錄");
    await move("win", "攔網");
    await tap("對方攻擊");
  };
  const returnToEditor = async ({ user }: Pick<Opened, "user">) => {
    const notice = await findNotice();
    await user.click(within(notice).getByRole("button", { name: "返回編輯" }));
    await waitFor(() => expect(notice).not.toBeInTheDocument());
  };
  const storedGame = (at: string) => {
    const game = FIRST_SET.game();
    const [set, ...others] = game.sets;
    const [first, last] = set!.entries;
    const changed = {
      ...last!,
      home: { action: "attack-fault", gamePlayerId: "p1" },
      away: { action: "block-point" },
      editedAt: at,
    };
    return {
      ...game,
      sets: [{ ...set!, entries: [first, changed], result: null }, ...others],
    };
  };
  const answerGame = (game: object) =>
    server.use(http.get("/api/games/game-1", () => HttpResponse.json(game)));

  it("says at once that nothing is saved without a connection, and asks again with every choice kept", async () => {
    const online = goOffline();
    const opened = await confirmReopening(saved);

    const notice = await findNotice();
    expect(notice).toHaveTextContent("目前沒有網路，這次修改沒有儲存。");
    expect(within(notice).getAllByRole("button")).toHaveLength(1);
    expect(opened.puts).toHaveLength(0);
    await returnToEditor(opened);
    expect(button("對方攔網")).toHaveAttribute("aria-pressed", "true");

    online.mockReturnValue(true);
    await sendAndConfirm(opened);

    await waitFor(() => expect(push).toHaveBeenCalledWith(recordingPage(0)));
    expect(opened.puts).toHaveLength(1);
    expect(opened.puts[0]!.body).toMatchObject([
      { home: { action: "attack-fault" }, away: { action: "block-point" } },
    ]);
  });

  it("says that the server cannot be reached, and never sends the edit later", async () => {
    const opened = await confirmReopening(unavailable);

    expect(await findNotice()).toHaveTextContent(
      "無法連上伺服器，這次修改沒有儲存。",
    );
    expect(opened.puts).toHaveLength(3);
    act(() => void window.dispatchEvent(new Event("online")));
    await returnToEditor(opened);

    expect(opened.store.getState().pendingWrites.pending).toEqual([]);
    expect(opened.puts).toHaveLength(3);
    expect(push).not.toHaveBeenCalled();
  });

  it("gives the reason of a refusal and leaves the original side free to choose", async () => {
    const opened = await confirmReopening((put, attempt) =>
      attempt === 1 ? refusal() : saved(put),
    );

    expect(await findNotice()).toHaveTextContent(
      "目前無法變更這一球的得分方，這次修改沒有儲存。",
    );
    await returnToEditor(opened);
    await chooseOriginalSide();
    await opened.user.click(
      within(opened.editor).getByTestId("preview-trigger"),
    );

    await waitFor(() => expect(opened.editor).not.toBeInTheDocument());
    expect(opened.puts[1]!.body).toMatchObject([
      { home: { action: "block-point" } },
    ]);
  });

  const signedOut = () =>
    HttpResponse.json(
      { code: "AUTHENTICATION", reason: "SESSION_REQUIRED" },
      { status: 401 },
    );
  it.each([
    ["refuses the edit", signedOut],
    [
      "is only found when the match is read after a lost answer",
      () => {
        server.use(http.get("/api/games/game-1", signedOut));
        return unavailable();
      },
    ],
  ])(
    "leaves the way to the sign-in page free, and promises nothing, when an ended session %s",
    async (_name, answer) => {
      const pushState = vi.spyOn(window.history, "pushState");
      const opened = await confirmReopening(answer);

      expect(await findNotice()).toHaveTextContent(
        "登入逾期，這次修改沒有儲存。請重新登入後再修改一次。",
      );
      expect(pushState).not.toHaveBeenCalled();
      expect(opened.store.getState().pendingWrites.pending).toEqual([]);
      await returnToEditor(opened);
      await opened.user.click(button("關閉"));
      await waitFor(() => expect(queryGivingUp()).toBeVisible());
    },
  );

  it("keeps an edit out of the queue when another recorder has fixed the winner meanwhile", async () => {
    const opened = await confirmReopening(() => {
      const game = FIRST_SET.game();
      const [set, ...others] = game.sets;
      const [, last] = set!.entries;
      const added = { ...last!, id: "added", seq: 2 };
      answerGame({
        ...game,
        sets: [
          {
            ...set!,
            targetScore: 25,
            entries: [...set!.entries, added],
            result: null,
          },
          ...others,
        ],
      });
      return refusal();
    });
    await returnToEditor(opened);

    await opened.user.click(
      within(opened.editor).getByTestId("preview-trigger"),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "目前無法變更這一球的得分方",
    );
    expect(opened.puts).toHaveLength(1);
    expect(opened.store.getState().pendingWrites.pending).toEqual([]);
    expect(opened.editor).toBeVisible();
  });

  it("opens the recording page when only the answer was lost", async () => {
    const { puts } = await confirmReopening((put) => {
      const [entry] = put.body as { at: string }[];
      answerGame(storedGame(entry!.at));
      return unavailable();
    });

    await waitFor(
      () => expect(push).toHaveBeenCalledWith(recordingPage(0)),
      slowly,
    );
    expect(puts).toHaveLength(3);
    expect(
      screen.queryByRole("alertdialog", { name: "尚未儲存" }),
    ).not.toBeInTheDocument();
  });

  it("asks the same question again when the change turns out to be stored", async () => {
    const opened = await confirmReopening((put, attempt) => {
      if (attempt > 3) return saved(put);
      answerGame(storedGame("2026-01-01T00:00:00.000Z"));
      return unavailable();
    });
    await returnToEditor(opened);

    await sendAndConfirm(opened);

    await waitFor(() => expect(push).toHaveBeenCalledWith(recordingPage(0)));
    expect(opened.puts).toHaveLength(4);
  });

  it.each([
    ["the close button", ({ user }: Opened) => user.click(button("關閉"))],
    ["Escape", ({ user }: Opened) => user.keyboard("{Escape}")],
    ["going back", goBack],
  ])(
    "asks before %s gives up an edit that was not saved",
    async (_name, leave) => {
      goOffline();
      const opened = await confirmReopening(saved);
      const { user, editor } = opened;
      await returnToEditor(opened);
      const findGivingUp = () =>
        screen.findByRole("alertdialog", { name: "要捨棄這次修改嗎？" });

      await leave(opened);
      await user.click(
        within(await findGivingUp()).getByRole("button", { name: "繼續編輯" }),
      );
      expect(editor).toBeVisible();
      expect(button("對方攔網")).toHaveAttribute("aria-pressed", "true");

      await leave(opened);
      await user.click(
        within(await findGivingUp()).getByRole("button", { name: "捨棄修改" }),
      );
      await waitFor(() => expect(editor).not.toBeInTheDocument());
      expect(
        screen.getByRole("dialog", { name: "第 1 局 · 2：0" }),
      ).toBeVisible();

      const pushState = vi.spyOn(window.history, "pushState");
      await goBack();
      expect(pushState).not.toHaveBeenCalled();
      const reopened = await openEditor(opened);
      await user.click(button("關閉"));
      await waitFor(() => expect(reopened).not.toBeInTheDocument());
      expect(queryGivingUp()).not.toBeInTheDocument();
    },
  );

  it("closes the question about giving up with Escape and keeps the edit", async () => {
    goOffline();
    const opened = await confirmReopening(saved);
    await returnToEditor(opened);
    await opened.user.click(button("關閉"));
    await waitFor(() => expect(queryGivingUp()).toBeVisible());

    await opened.user.keyboard("{Escape}");

    await waitFor(() => expect(queryGivingUp()).not.toBeInTheDocument());
    expect(opened.editor).toBeVisible();
  });

  it.each([
    [
      "is saved",
      saved,
      () => waitFor(() => expect(push).toHaveBeenCalledWith(recordingPage(0))),
    ],
    ["is refused", refusal, (_opened: Opened) => findNotice()],
  ])(
    "does not offer to give up an edit while it is sent again, nor after it %s",
    async (_name, answer, settled) => {
      const gate = deferred();
      const online = goOffline();
      const opened = await confirmReopening(async (put) => {
        await gate.promise;
        return answer(put);
      });
      await returnToEditor(opened);
      online.mockReturnValue(true);
      await sendAndConfirm(opened);

      await goBack();
      expect(queryGivingUp()).not.toBeInTheDocument();
      gate.release();

      await settled(opened);
      expect(queryGivingUp()).not.toBeInTheDocument();
    },
  );

  it("closes without that question once an edit that keeps the winner has gone to the queue", async () => {
    goOffline();
    const opened = await confirmReopening(unavailable);
    await returnToEditor(opened);
    await chooseOriginalSide();
    await opened.user.click(
      within(opened.editor).getByTestId("preview-trigger"),
    );
    await waitFor(() =>
      expect(opened.store.getState().pendingWrites.pending).toHaveLength(1),
    );
    act(() =>
      exhaustPendingWriteRetries(
        opened.store,
        writeKey(opened.store.getState().pendingWrites.pending[0]!.entry),
      ),
    );

    await opened.user.click(button("關閉"));

    await waitFor(() => expect(opened.editor).not.toBeInTheDocument());
    expect(queryGivingUp()).not.toBeInTheDocument();
  });

  it("closes the edit when the page is left during the send, and tells the recorder that it was not saved", async () => {
    const gate = deferred();
    const opened = await confirmReopening(async () => {
      await gate.promise;
      return refusal();
    });
    await waitFor(() => expect(opened.puts).toHaveLength(1));

    opened.leavePage();
    expect(opened.store.getState().game.editing.entryDraft.id).toBeFalsy();
    gate.release();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "目前無法變更這一球的得分方，這次修改沒有儲存。",
    );
  });

  it("shows the match as the server holds it when another device has ended it once more", async () => {
    await confirmReopening((put) => {
      const game = HAND_ENDED_MATCH.game();
      const [set] = game.sets;
      const entries = [set!.entries[0], ...(put.body as object[])];
      answerGame({ ...game, sets: [{ ...set!, entries, result: null }] });
      return saved(put);
    }, HAND_ENDED_MATCH);

    await waitFor(() => expect(push).toHaveBeenCalledWith(recordingPage(0)));
    expect(
      await screen.findByRole("button", {
        name: /^第 1 局 已結束/,
        hidden: true,
      }),
    ).toBeInTheDocument();
  });

  it("stays on the overview when the edit keeps the winner", async () => {
    const { puts, user, editor } = await openLastRally(FIRST_SET, saved);
    await move("win", "攔網");
    await tap("對方攻擊");
    await user.click(within(editor).getByTestId("preview-trigger"));

    await waitFor(() => expect(editor).not.toBeInTheDocument());
    expect(puts).toHaveLength(1);
    expect(push).not.toHaveBeenCalled();
  });
});
