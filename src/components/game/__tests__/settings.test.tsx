import Game from "@/components/game";
import { SetsList } from "@/components/game/sets/list";
import { Toaster } from "@/components/ui/toaster";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import { readSetCompletion } from "@/lib/features/game/set-completion-slice";
import { createRecordedRally } from "@test/support/fixtures/entries";
import { createLineupGame } from "@test/support/fixtures/lineup-game";
import { deferred } from "@test/support/gates";
import { answerEntries } from "@test/support/msw/entries";
import { server } from "@test/support/msw/server";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import { renderGame } from "@test/support/react/render-game";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));

const base = createLineupGame();

const rally = (home: number, away: number, id = "e1", seq = 0) =>
  createRecordedRally({
    id,
    seq,
    win: home > away,
    home: { ...createRecordedRally().home, score: home },
    away: { ...createRecordedRally().away, score: away },
  });

const setAt = (
  home: number,
  away: number,
  { targetScore = 25, win = null as boolean | null } = {},
) => ({
  ...base.sets[0]!,
  targetScore,
  win,
  entries: [rally(home, away)],
});

type SetFixture = ReturnType<typeof setAt>;

const gameWith = (...sets: SetFixture[]) => ({ ...base, sets });

const withTarget = (
  game: ReturnType<typeof gameWith>,
  setIndex: number,
  targetScore: number,
  win: boolean | null,
) => ({
  ...game,
  sets: game.sets.map((set, i) =>
    i === setIndex ? { ...set, targetScore, win } : set,
  ),
});

type TargetPut = {
  si: string | null;
  body: { expected: number | null; requested: number };
};

const answerTarget = (
  ...responders: (() => Response | Promise<Response>)[]
) => {
  const puts: TargetPut[] = [];
  server.use(
    http.put("/api/games/game-1/sets/target", async ({ request }) => {
      puts.push({
        si: new URL(request.url).searchParams.get("si"),
        body: (await request.json()) as TargetPut["body"],
      });
      return responders[Math.min(puts.length, responders.length) - 1]!();
    }),
  );
  return puts;
};

const setUp = async (
  ui: ReactNode,
  game: ReturnType<typeof gameWith>,
  isReady: () => Promise<unknown>,
) => {
  const view = renderGame(
    <PendingWritesOwner>
      {ui}
      <Toaster />
    </PendingWritesOwner>,
    game as never,
  );
  await view.gameLoaded();
  await isReady();
  await waitFor(() =>
    expect(document.body).not.toHaveStyle({ pointerEvents: "none" }),
  );
  return { ...view, user: userEvent.setup() };
};

const openPage = (game: ReturnType<typeof gameWith>, setIndex = 0) =>
  setUp(<Game gameId="game-1" setIndex={setIndex} />, game, () =>
    screen.findByText("賽事資訊與設定"),
  );

const openList = (game: ReturnType<typeof gameWith>) =>
  setUp(<SetsList gameId="game-1" />, game, () =>
    screen.findByRole("button", { name: /^新增一局/ }),
  );

type User = ReturnType<typeof userEvent.setup>;

const dialog = () => within(screen.getByRole("dialog"));
const settings = () =>
  screen.getByRole("dialog", { name: "賽事資訊與設定", hidden: true });
const targetRow = () => screen.findByRole("button", { name: /^目標分數/ });
const editor = (setIndex = 0) =>
  screen.queryByRole("dialog", { name: `第 ${setIndex + 1} 局目標分數` });
const done = () => screen.getByRole("button", { name: "完成" });

const openEditor = async (user: User) => {
  await user.click(screen.getByRole("button", { name: "賽事資訊與設定" }));
  await user.click(await targetRow());
};

const typeCustom = async (user: User, value: string) => {
  await user.click(screen.getByRole("button", { name: "自訂" }));
  await user.clear(screen.getByLabelText("目標分數自訂分數"));
  await user.type(screen.getByLabelText("目標分數自訂分數"), value);
};

beforeEach(() => localStorage.clear());

describe("editing a set's target score", () => {
  it("saves a custom target with the value the editor was opened with and returns to the list", async () => {
    const game = gameWith(setAt(25, 10, { win: true }), setAt(13, 9));
    const answered = deferred();
    const puts = answerTarget(async () => {
      await answered.promise;
      return HttpResponse.json(withTarget(game, 1, 21, null));
    });
    const { user } = await openPage(game, 1);

    await openEditor(user);
    await typeCustom(user, "21");
    await user.click(done());

    expect(await screen.findByRole("button", { name: "完成" })).toBeDisabled();
    answered.release();

    await waitFor(() => expect(editor(1)).not.toBeInTheDocument());
    expect(puts).toEqual([{ si: "1", body: { expected: 25, requested: 21 } }]);
    expect(await targetRow()).toHaveAccessibleName("目標分數 21 分");
    expect(await targetRow()).toHaveFocus();
    expect(within(settings()).getByText("已儲存")).toBeInTheDocument();

    await user.click(await targetRow());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(editor(1)).not.toBeInTheDocument());
    expect(settings()).toBeInTheDocument();
    expect(screen.queryByText("已儲存")).not.toBeInTheDocument();
  });

  it("refuses values outside 1 to 99 while typing and keeps the typed number when a preset was tried", async () => {
    const puts = answerTarget(() => HttpResponse.json(base));
    const { user } = await openPage(gameWith(setAt(13, 9)));
    await openEditor(user);

    await typeCustom(user, "0");
    expect(
      screen.getByLabelText("目標分數自訂分數"),
    ).toHaveAccessibleDescription("請輸入 1 到 99 的整數。");
    expect(screen.getByLabelText("目標分數自訂分數")).toBeInvalid();
    expect(done()).toBeDisabled();

    await user.clear(screen.getByLabelText("目標分數自訂分數"));
    expect(
      screen.getByLabelText("目標分數自訂分數"),
    ).toHaveAccessibleDescription("請輸入 1 到 99 的整數。");
    expect(done()).toBeDisabled();

    await user.type(screen.getByLabelText("目標分數自訂分數"), "21");
    expect(done()).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "15 分" }));
    await user.click(screen.getByRole("button", { name: "自訂" }));
    expect(screen.getByLabelText("目標分數自訂分數")).toHaveValue("21");
    expect(puts).toHaveLength(0);
  });

  it("discards the input on 取消", async () => {
    const puts = answerTarget(() => HttpResponse.json(base));
    const { user } = await openPage(gameWith(setAt(13, 9)));
    await openEditor(user);

    await typeCustom(user, "21");
    await user.click(screen.getByRole("button", { name: "取消" }));

    await waitFor(() => expect(editor()).not.toBeInTheDocument());
    expect(await targetRow()).toHaveAccessibleName("目標分數 25 分");
    expect(puts).toHaveLength(0);
  });

  it("asks before a target ends the set, and stays on the list when the page moves to the interval", async () => {
    const game = gameWith(setAt(23, 10));
    const puts = answerTarget(() =>
      HttpResponse.json(withTarget(game, 0, 21, true)),
    );
    const { user } = await openPage(game);
    await openEditor(user);

    await typeCustom(user, "21");
    expect(
      screen.getByText(
        /目前比分 23：10。改成 21 分後，這一局會立即結束，由.+獲勝。$/,
      ),
    ).toBeInTheDocument();
    await user.click(done());

    const question = screen.getByRole("alertdialog", {
      name: "儲存並結束第 1 局？",
    });
    expect(question).toHaveTextContent(/23.*勝方.*第 1 局.*10/);
    expect(question).toHaveTextContent("已記錄的球都會保留。");
    await user.click(within(question).getByRole("button", { name: "取消" }));
    expect(puts).toHaveLength(0);
    expect(screen.getByLabelText("目標分數自訂分數")).toHaveValue("21");

    await user.click(done());
    await user.click(screen.getByRole("button", { name: "結束第 1 局" }));

    await waitFor(() => expect(editor()).not.toBeInTheDocument());
    expect(
      within(settings()).getByText("第 1 局 · 獲勝 23：10"),
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(
      await screen.findByRole("button", { name: "新的一局" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "賽事資訊與設定" }),
    ).toHaveFocus();
  });

  it("reopens a finished set from the interval and confirms its second ending again", async () => {
    const finished = gameWith(setAt(24, 22, { targetScore: 24, win: true }));
    const reopened = withTarget(finished, 0, 25, null);
    answerTarget(() => HttpResponse.json(reopened));
    const { user, store } = await openPage(finished);
    act(() => {
      store.dispatch({
        type: "setCompletion/recorded",
        payload: { gameId: "game-1", setIndex: 0, confirmed: true },
      });
    });

    await openEditor(user);
    await user.click(screen.getByRole("button", { name: "25 分" }));
    await user.click(done());
    await user.click(screen.getByRole("button", { name: "恢復第 1 局" }));
    await waitFor(() => expect(editor()).not.toBeInTheDocument());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(await screen.findByTestId("recording-controls")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "賽事資訊與設定" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      readSetCompletion(store.getState().setCompletion, "game-1", 0),
    ).toBeUndefined();

    const answered = deferred();
    answerEntries(async () => {
      await answered.promise;
      return HttpResponse.json({
        entries: [rally(25, 22, "e2", 1)],
        setCompletionConfirmed: true,
      });
    });
    act(() => {
      store.dispatch(
        pendingWritesActions.enqueued({
          gameId: "game-1",
          setIndex: 0,
          entry: { ...rally(25, 22, "e2", 1), at: "2026-12-23T00:00:00.000Z" },
          isEdit: false,
        } as never),
      );
    });
    expect(
      await screen.findByRole("alertdialog", { name: "正在記錄本局結果…" }),
    ).toBeInTheDocument();
    answered.release();
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
  });

  it("counts a rally that has not been sent yet when it asks", async () => {
    const { user, store } = await openPage(gameWith(setAt(20, 10)));
    const answered = deferred();
    answerEntries(async () => {
      await answered.promise;
      return HttpResponse.json({ entries: [rally(21, 10, "e2", 1)] });
    });
    act(() => {
      store.dispatch(
        pendingWritesActions.enqueued({
          gameId: "game-1",
          setIndex: 0,
          entry: { ...rally(21, 10, "e2", 1), at: "2026-12-23T00:00:00.000Z" },
          isEdit: false,
        } as never),
      );
    });

    await openEditor(user);
    await typeCustom(user, "21");
    await user.click(done());

    expect(
      screen.getByRole("alertdialog", { name: "儲存並結束第 1 局？" }),
    ).toHaveTextContent("21");

    answered.release();
    await waitFor(() =>
      expect(store.getState().pendingWrites.pending).toHaveLength(0),
    );
  });

  it("keeps a rally written while the change was on its way", async () => {
    const game = gameWith(setAt(13, 9));
    const answered = deferred();
    answerTarget(async () => {
      await answered.promise;
      return HttpResponse.json(withTarget(game, 0, 21, null));
    });
    answerEntries(() =>
      HttpResponse.json({ entries: [rally(14, 9, "e2", 1)] }),
    );
    const { user, store } = await openPage(game);
    await openEditor(user);
    await typeCustom(user, "21");
    await user.click(done());

    act(() => {
      store.dispatch(
        pendingWritesActions.enqueued({
          gameId: "game-1",
          setIndex: 0,
          entry: { ...rally(14, 9, "e2", 1), at: "2026-12-23T00:00:00.000Z" },
          isEdit: false,
        } as never),
      );
    });
    await waitFor(() =>
      expect(store.getState().pendingWrites.pending).toHaveLength(0),
    );
    answered.release();

    await waitFor(() => expect(editor()).not.toBeInTheDocument());
    expect(
      within(settings()).getByText("第 1 局 · 進行中 14：9"),
    ).toBeInTheDocument();
  });

  it("keeps the input when saving fails and says so", async () => {
    answerTarget(() => HttpResponse.error());
    const { user } = await openPage(gameWith(setAt(13, 9)));
    await openEditor(user);
    await typeCustom(user, "21");

    await user.click(done());

    expect(await screen.findByText("連線異常")).toBeInTheDocument();
    expect(screen.getByLabelText("目標分數自訂分數")).toHaveValue("21");
    await waitFor(() => expect(done()).toBeEnabled());
  });

  it("shows the target another person saved before replacing it", async () => {
    const game = gameWith(setAt(13, 9));
    const puts = answerTarget(
      () =>
        HttpResponse.json(
          { code: "CONFLICT", reason: "TARGET_SCORE_CHANGED", current: 15 },
          { status: 409 },
        ),
      () => HttpResponse.json(withTarget(game, 0, 21, null)),
    );
    const { user } = await openPage(game);
    await openEditor(user);
    await typeCustom(user, "21");
    await user.click(done());

    const question = await screen.findByRole("alertdialog", {
      name: "目標分數剛被其他人變更",
    });
    expect(question).toHaveTextContent(
      "目前是「15 分」。要改成你選的「21 分」嗎？",
    );
    expect(puts).toHaveLength(1);
    await user.click(
      within(question).getByRole("button", { name: "改成我選的" }),
    );

    await waitFor(() => expect(editor()).not.toBeInTheDocument());
    expect(puts[1]!.body).toEqual({ expected: 15, requested: 21 });
    expect(await targetRow()).toHaveAccessibleName("目標分數 21 分");
  });

  it("takes over the other person's target when it is kept", async () => {
    const puts = answerTarget(() =>
      HttpResponse.json(
        { code: "CONFLICT", reason: "TARGET_SCORE_CHANGED", current: 15 },
        { status: 409 },
      ),
    );
    const { user } = await openPage(gameWith(setAt(13, 9)));
    await openEditor(user);
    await typeCustom(user, "21");
    await user.click(done());
    await user.click(await screen.findByRole("button", { name: "保留目前的" }));

    expect(screen.getByRole("button", { name: "15 分" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "取消" }));
    expect(await targetRow()).toHaveAccessibleName("目標分數 15 分");
    expect(puts).toHaveLength(1);
  });
});

describe("the target score of other sets", () => {
  it("changes the first set after the second has started and says that the match resumes", async () => {
    const decided = {
      ...gameWith(
        setAt(21, 10, { targetScore: 21, win: true }),
        setAt(25, 10, { win: true }),
      ),
      win: true,
    } as ReturnType<typeof gameWith>;
    const puts = answerTarget(() =>
      HttpResponse.json({ ...withTarget(decided, 0, 25, null), win: null }),
    );
    const { user } = await openList(decided);

    await user.click(screen.getByRole("button", { name: /第 1 局/ }));
    await user.click(await screen.findByRole("button", { name: "檢視設定" }));
    expect(await targetRow()).toHaveAccessibleName("目標分數 21 分");
    await user.click(await targetRow());
    await user.click(screen.getByRole("button", { name: "25 分" }));
    await user.click(done());

    const question = screen.getByRole("alertdialog", {
      name: "儲存並恢復比賽？",
    });
    expect(question).toHaveTextContent(/21.*第 1 局進行中.*10/);
    expect(question).toHaveTextContent(/1.*局數進行中.*0/);
    expect(question).toHaveTextContent("整場比賽會恢復進行中。");
    await user.click(
      within(question).getByRole("button", { name: "恢復比賽" }),
    );

    await waitFor(() => expect(editor()).not.toBeInTheDocument());
    expect(puts).toEqual([{ si: "0", body: { expected: 21, requested: 25 } }]);
    expect(
      within(screen.getByRole("dialog", { name: "第 1 局設定" })).getByText(
        "已儲存",
      ),
    ).toBeInTheDocument();
  });

  it("starts a set with the chosen target, which survives a look at a player", async () => {
    const posts: unknown[] = [];
    server.use(
      http.post("/api/games/game-1/sets", async ({ request }) => {
        posts.push(await request.json());
        return HttpResponse.json(gameWith(setAt(25, 10, { win: true })));
      }),
    );
    const targetPuts = answerTarget(() => HttpResponse.json(base));
    const { user } = await openList(gameWith(setAt(25, 10, { win: true })));

    await user.click(screen.getByRole("button", { name: "新增一局" }));
    expect(await targetRow()).toHaveAccessibleName("目標分數 25 分");
    await user.click(await targetRow());
    await typeCustom(user, "21{Enter}");

    await waitFor(() => expect(editor(1)).not.toBeInTheDocument());
    expect(posts).toHaveLength(0);
    expect(await targetRow()).toHaveAccessibleName("目標分數 21 分");

    await user.click(dialog().getAllByText("1")[0]!);
    expect(dialog().getByText("球員資訊")).toBeInTheDocument();
    await user.click(dialog().getAllByText("1")[0]!);

    await user.click(await screen.findByRole("button", { name: "開始新一局" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({ targetScore: 21 });
    expect(targetPuts).toHaveLength(0);
  });
});

type Scoring = {
  setCount: number;
  targetScore: number | null;
  decidingSetPoints: number;
};

const bestOf = (
  setCount: number,
  targetScore = 25,
  decidingSetPoints = 15,
) => ({
  setCount,
  targetScore,
  decidingSetPoints,
});

const withFormat = (
  game: ReturnType<typeof gameWith>,
  scoring: Scoring,
  win: boolean | null = null,
) =>
  ({ ...game, win, info: { ...game.info, scoring } }) as unknown as ReturnType<
    typeof gameWith
  >;

const answerScoring = (...responders: (() => Response)[]) => {
  const puts: { expected: Scoring; requested: Scoring }[] = [];
  server.use(
    http.put("/api/games/game-1/scoring", async ({ request }) => {
      puts.push((await request.json()) as (typeof puts)[number]);
      return responders[puts.length - 1]!();
    }),
  );
  return puts;
};

const formatRow = () => screen.findByRole("button", { name: /^賽制/ });
const format = (name: string | RegExp) => screen.getByRole("button", { name });
const points = (label: string) =>
  within(screen.getByRole("group", { name: label }));

const openFormat = async (user: User) => {
  await user.click(screen.getByRole("button", { name: "賽事資訊與設定" }));
  await user.click(await formatRow());
};

describe("editing the match format", () => {
  it("saves the format with the values the editor was opened with", async () => {
    const game = withFormat(gameWith(setAt(13, 9)), bestOf(3));
    const puts = answerScoring(() =>
      HttpResponse.json(withFormat(game, bestOf(5, 21, 11))),
    );
    const { user } = await openPage(game);
    await openFormat(user);
    expect(format("BO3")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("三戰兩勝，第 3 局是決勝局。")).toBeInTheDocument();

    await user.click(format("BO5"));
    expect(screen.getByText("五戰三勝，第 5 局是決勝局。")).toBeInTheDocument();
    await user.click(points("每局目標分數").getByText("自訂"));
    await user.type(screen.getByLabelText("每局目標分數自訂分數"), "21");
    await user.click(points("決勝局目標分數").getByText("自訂"));
    await user.type(screen.getByLabelText("決勝局目標分數自訂分數"), "11");
    await user.click(done());

    await waitFor(() => expect(format(/^賽制/)).toHaveFocus());
    expect(puts).toEqual([
      { expected: bestOf(3), requested: bestOf(5, 21, 11) },
    ]);
    expect(format(/^賽制/)).toHaveAccessibleName(
      "賽制 BO5 · 每局 21 分 · 決勝局 11 分",
    );
    expect(within(settings()).getByText("已儲存")).toBeInTheDocument();
    expect(await targetRow()).toHaveAccessibleName("目標分數 25 分");
  });

  it("asks for a deciding-set target only when the format has a deciding set", async () => {
    const game = withFormat(gameWith(setAt(13, 9)), bestOf(3));
    const puts = answerScoring(() =>
      HttpResponse.json(withFormat(game, bestOf(1))),
    );
    const { user } = await openPage(game);
    await openFormat(user);

    await user.click(points("決勝局目標分數").getByText("自訂"));
    await user.type(screen.getByLabelText("決勝局目標分數自訂分數"), "0");
    expect(done()).toBeDisabled();
    await user.click(format("單局"));

    expect(
      screen.queryByRole("group", { name: "決勝局目標分數" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("只打一局，沒有決勝局。")).toBeInTheDocument();
    await user.click(done());
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]!.requested).toEqual(bestOf(1));
    await waitFor(() =>
      expect(format(/^賽制/)).toHaveAccessibleName("賽制 單局 · 每局 25 分"),
    );
  });

  it("disables a format with fewer sets than have started and says why", async () => {
    const { user } = await openPage(
      withFormat(
        gameWith(setAt(25, 10, { win: true }), setAt(13, 9)),
        bestOf(3),
      ),
      1,
    );
    await openFormat(user);

    expect(format(/^單局/)).toBeDisabled();
    expect(format(/^單局/)).toHaveAccessibleName("單局 已開始第 2 局");
    expect(format("BO3")).toBeEnabled();
    expect(format("BO5")).toBeEnabled();
  });

  it("asks before a shorter format decides the match", async () => {
    const game = withFormat(
      gameWith(
        setAt(25, 10, { win: true }),
        setAt(10, 25, { win: false }),
        setAt(25, 20, { win: true }),
      ),
      bestOf(5),
    );
    const puts = answerScoring(() =>
      HttpResponse.json(withFormat(game, bestOf(3), true)),
    );
    const { user } = await openPage(game, 2);
    expect(format("新的一局")).toBeEnabled();
    await openFormat(user);
    await user.click(format("BO3"));
    await user.click(done());

    const question = screen.getByRole("alertdialog", {
      name: "儲存並結束比賽？",
    });
    expect(question).toHaveTextContent(/2.*勝方.*局數.*1/);
    expect(puts).toHaveLength(0);
    await user.click(
      within(question).getByRole("button", { name: "結束比賽" }),
    );

    await waitFor(() => expect(format(/^賽制/)).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(format(/^新的一局/)).toHaveAccessibleName(
        "新的一局 比賽已分出勝負",
      ),
    );
    expect(format(/^新的一局/)).toBeDisabled();
  });

  it("shows the format another person saved before replacing it", async () => {
    const game = withFormat(gameWith(setAt(13, 9)), bestOf(3));
    const puts = answerScoring(() =>
      HttpResponse.json(
        { code: "CONFLICT", reason: "SCORING_CHANGED", current: bestOf(5, 21) },
        { status: 409 },
      ),
    );
    const { user } = await openPage(game);
    await openFormat(user);
    await user.click(format("單局"));
    await user.click(done());

    const question = await screen.findByRole("alertdialog", {
      name: "賽制剛被其他人變更",
    });
    expect(question).toHaveTextContent(
      "目前是「BO5 · 每局 21 分 · 決勝局 15 分」。要改成你選的「單局 · 每局 25 分」嗎？",
    );
    await user.click(
      within(question).getByRole("button", { name: "保留目前的" }),
    );

    expect(format("BO5")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("每局目標分數自訂分數")).toHaveValue("21");
    expect(puts).toHaveLength(1);
  });

  it("sends an older match's missing default target as null", async () => {
    const game = withFormat(gameWith(setAt(13, 9)), {
      setCount: 3,
      decidingSetPoints: 15,
    } as Scoring);
    const puts = answerScoring(() =>
      HttpResponse.json(withFormat(game, bestOf(5))),
    );
    const { user } = await openPage(game);
    await openFormat(user);
    await user.click(format("BO5"));
    await user.click(done());

    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toEqual({
      expected: { ...bestOf(3), targetScore: null },
      requested: bestOf(5),
    });
  });
});

describe("the buttons that add a set", () => {
  it("say that an undecided match has all the sets of its format", async () => {
    await openList(withFormat(gameWith(setAt(13, 9)), bestOf(1)));

    expect(format(/^新增一局/)).toBeDisabled();
    expect(format(/^新增一局/)).toHaveAccessibleName("新增一局 已達賽制的局數");
  });

  it("are enabled again once a change reopens the match", async () => {
    const game = withFormat(
      gameWith(setAt(25, 10, { win: true })),
      bestOf(1),
      true,
    );
    answerScoring(() => HttpResponse.json(withFormat(game, bestOf(3))));
    const { user } = await openPage(game);
    expect(format(/^新的一局/)).toBeDisabled();

    await openFormat(user);
    await user.click(format("BO3"));
    await user.click(done());
    await user.click(screen.getByRole("button", { name: "恢復比賽" }));
    await waitFor(() => expect(format(/^賽制/)).toHaveFocus());
    await user.keyboard("{Escape}");

    await waitFor(() => expect(format("新的一局")).toBeEnabled());
  });
});
