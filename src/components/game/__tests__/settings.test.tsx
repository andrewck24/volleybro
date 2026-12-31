import type { ScoringAction } from "@/entities/game";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import { readSetCompletion } from "@/lib/features/game/set-completion-slice";
import {
  base,
  createScoredGame,
  createScoredSet,
  type ScoredGame,
} from "@test/support/fixtures/scored-game";
import { rallyTo } from "@test/support/fixtures/rallies";
import { deferred } from "@test/support/gates";
import { answerEntries } from "@test/support/msw/entries";
import { server } from "@test/support/msw/server";
import {
  openRecordingPage,
  openOverviewPage,
  querySettingsSheet,
} from "@test/support/react/open-game-page";
import { act, screen, waitFor, within } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { byScore } from "@test/support/fixtures/results";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/game/game-1",
  useRouter: () => ({ push, back: vi.fn() }),
}));

const withTarget = (
  game: ScoredGame,
  setIndex: number,
  targetScore: number,
  win: boolean | null,
) => ({
  ...game,
  sets: game.sets.map((set, i) =>
    i === setIndex ? { ...set, targetScore, result: byScore(win) } : set,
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

type User = ReturnType<typeof userEvent.setup>;

const dialog = () => within(screen.getByRole("dialog"));
const settings = () =>
  screen.getByRole("dialog", { name: "比賽設定", hidden: true });
const targetRow = () => screen.findByRole("button", { name: /^目標分數/ });
const editor = (setIndex = 0) =>
  screen.queryByRole("dialog", { name: `第 ${setIndex + 1} 局目標分數` });
const done = () => screen.getByRole("button", { name: "完成" });

const openEditor = async (user: User) => {
  await user.click(screen.getByRole("button", { name: "比賽設定" }));
  await user.click(await targetRow());
};

const typeCustom = async (user: User, value: string) => {
  await user.click(screen.getByRole("button", { name: "自訂" }));
  await user.clear(screen.getByLabelText("目標分數自訂分數"));
  await user.type(screen.getByLabelText("目標分數自訂分數"), value);
};

beforeEach(() => localStorage.clear());

const correctedAt = (minute: number) => ({
  ...rallyTo(13, 9),
  away: { action: "defense-fault" as ScoringAction },
  editedAt: `2026-12-23T00:0${minute}:00.000Z`,
});

describe("editing a set's target score", () => {
  it("saves a custom target with the value the editor was opened with and returns to the list", async () => {
    const game = createScoredGame(
      createScoredSet(25, 10, { win: true }),
      createScoredSet(13, 9),
    );
    const answered = deferred();
    const puts = answerTarget(async () => {
      await answered.promise;
      return HttpResponse.json(withTarget(game, 1, 21, null));
    });
    const { user } = await openRecordingPage(game, 1);

    await openEditor(user);
    await typeCustom(user, "21");
    await user.click(done());

    expect(await screen.findByRole("button", { name: "完成" })).toBeDisabled();
    expect(screen.getByLabelText("目標分數自訂分數")).toBeDisabled();
    expect(screen.getByRole("button", { name: "15 分" })).toBeDisabled();
    answered.release();

    await waitFor(() => expect(editor(1)).not.toBeInTheDocument());
    expect(puts).toEqual([{ si: "1", body: { expected: 25, requested: 21 } }]);
    expect(await targetRow()).toHaveAccessibleName("目標分數 21 分");
    const row = await targetRow();
    await waitFor(() => expect(row).toHaveFocus());
    expect(within(settings()).getByText("已儲存")).toBeInTheDocument();

    await user.click(await targetRow());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(editor(1)).not.toBeInTheDocument());
    expect(settings()).toBeInTheDocument();
    expect(screen.queryByText("已儲存")).not.toBeInTheDocument();
  });

  it("refuses values outside 1 to 99 while typing and keeps the typed number when a preset was tried", async () => {
    const puts = answerTarget(() => HttpResponse.json(base));
    const { user } = await openRecordingPage(
      createScoredGame(createScoredSet(13, 9)),
    );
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

  it("says 已儲存 only in the lineup window when the target is changed there", async () => {
    const game = createScoredGame(createScoredSet(13, 9));
    answerTarget(() => HttpResponse.json(withTarget(game, 0, 21, null)));
    const { user } = await openRecordingPage(game);
    await user.click(screen.getByRole("button", { name: "比賽設定" }));
    await user.click(
      await screen.findByRole("button", { name: /^先發陣容與發球權/ }),
    );
    await user.click(await targetRow());
    await typeCustom(user, "21");
    await user.click(done());

    const lineup = await screen.findByRole("dialog", { name: "第 1 局設定" });
    expect(await within(lineup).findByText("已儲存")).toBeVisible();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(lineup).not.toBeInTheDocument());
    expect(settings()).toBeVisible();
    expect(screen.queryByText("已儲存")).not.toBeInTheDocument();
  });

  it("closes the sheet when a target changed in the lineup window ends the set", async () => {
    const game = createScoredGame(createScoredSet(21, 13));
    answerTarget(() => HttpResponse.json(withTarget(game, 0, 21, true)));
    const { user } = await openRecordingPage(game);
    await user.click(screen.getByRole("button", { name: "比賽設定" }));
    await user.click(
      await screen.findByRole("button", { name: /^先發陣容與發球權/ }),
    );
    await user.click(await targetRow());
    await typeCustom(user, "21");
    await user.click(done());
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "結束第 1 局",
      }),
    );

    await waitFor(() => expect(querySettingsSheet()).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "新的一局" })).toBeVisible();
  });

  it("sends an unchanged target on 完成 and closes", async () => {
    const game = createScoredGame(createScoredSet(13, 9));
    const puts = answerTarget(() => HttpResponse.json(game));
    const { user } = await openRecordingPage(game);
    await openEditor(user);
    await user.click(done());

    await waitFor(() => expect(editor()).not.toBeInTheDocument());
    expect(puts).toEqual([{ si: "0", body: { expected: 25, requested: 25 } }]);
  });

  it("discards the input on 取消", async () => {
    const puts = answerTarget(() => HttpResponse.json(base));
    const { user } = await openRecordingPage(
      createScoredGame(createScoredSet(13, 9)),
    );
    await openEditor(user);

    await typeCustom(user, "21");
    await user.click(screen.getByRole("button", { name: "取消" }));

    await waitFor(() => expect(editor()).not.toBeInTheDocument());
    expect(await targetRow()).toHaveAccessibleName("目標分數 25 分");
    expect(puts).toHaveLength(0);
  });

  it("asks before a target ends the set, then closes the sheet and shows the between-sets screen", async () => {
    const game = createScoredGame(createScoredSet(23, 10));
    const puts = answerTarget(() =>
      HttpResponse.json(withTarget(game, 0, 21, true)),
    );
    const { user } = await openRecordingPage(game);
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

    await waitFor(() => expect(querySettingsSheet()).not.toBeInTheDocument());
    expect(editor()).not.toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "新的一局" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "比賽設定" })).toHaveFocus(),
    );
  });

  it("closes the sheet after a target ends the set and its match", async () => {
    const game = createScoredGame(
      createScoredSet(25, 10, { win: true }),
      createScoredSet(23, 10),
    );
    const bestOfThree = {
      ...game,
      info: { ...game.info, format: { ...game.info.format, maxSets: 3 } },
    };
    answerTarget(() =>
      HttpResponse.json({
        ...withTarget(bestOfThree, 1, 21, true),
        result: byScore(true),
      }),
    );
    const { user } = await openRecordingPage(bestOfThree, 1);
    await openEditor(user);

    await typeCustom(user, "21");
    await user.click(done());
    await user.click(screen.getByRole("button", { name: "結束比賽" }));

    await waitFor(() => expect(querySettingsSheet()).not.toBeInTheDocument());
    expect(editor(1)).not.toBeInTheDocument();
  });

  it("closes only the question on Escape and keeps the input", async () => {
    const game = createScoredGame(createScoredSet(23, 10));
    const puts = answerTarget(() =>
      HttpResponse.json(withTarget(game, 0, 21, true)),
    );
    const { user } = await openRecordingPage(game);
    await openEditor(user);
    await typeCustom(user, "21");
    await user.click(done());
    await screen.findByRole("alertdialog", { name: "儲存並結束第 1 局？" });

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText("目標分數自訂分數")).toHaveValue("21");
    await waitFor(() => expect(done()).toHaveFocus());
    expect(puts).toHaveLength(0);
  });

  it("reopens a finished set from the interval and confirms its second ending again", async () => {
    const finished = createScoredGame(
      createScoredSet(24, 22, { targetScore: 24, win: true }),
    );
    const reopened = withTarget(finished, 0, 25, null);
    answerTarget(() => HttpResponse.json(reopened));
    const { user, store } = await openRecordingPage(finished);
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
    expect(await screen.findByTestId("recording-controls")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "比賽設定" }),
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
        entries: [rallyTo(25, 22)],
        setCompletionConfirmed: true,
      });
    });
    act(() => {
      store.dispatch(
        pendingWritesActions.enqueued({
          gameId: "game-1",
          setIndex: 0,
          entry: { ...rallyTo(25, 22), at: "2026-12-23T00:00:00.000Z" },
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
    const { user, store } = await openRecordingPage(
      createScoredGame(createScoredSet(20, 10)),
    );
    const answered = deferred();
    answerEntries(async () => {
      await answered.promise;
      return HttpResponse.json({ entries: [rallyTo(21, 10)] });
    });
    act(() => {
      store.dispatch(
        pendingWritesActions.enqueued({
          gameId: "game-1",
          setIndex: 0,
          entry: { ...rallyTo(21, 10), at: "2026-12-23T00:00:00.000Z" },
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

  it.each([
    ["a rally", rallyTo(14, 9), false, "14"],
    ["an edit", correctedAt(2), true, "防守"],
  ])(
    "keeps %s written while the change was on its way",
    async (_label, written, isEdit, shown) => {
      const game = createScoredGame(createScoredSet(13, 9));
      const answered = deferred();
      answerTarget(async () => {
        await answered.promise;
        return HttpResponse.json(withTarget(game, 0, 21, null));
      });
      answerEntries(() => HttpResponse.json({ entries: [written] }));
      const { user, store } = await openRecordingPage(game);
      await openEditor(user);
      await typeCustom(user, "21");
      await user.click(done());

      act(() => {
        store.dispatch(
          pendingWritesActions.enqueued({
            gameId: "game-1",
            setIndex: 0,
            entry: { ...written, at: "2026-12-23T00:00:00.000Z" },
            isEdit,
          } as never),
        );
      });
      await waitFor(() =>
        expect(store.getState().pendingWrites.pending).toHaveLength(0),
      );
      answered.release();

      await waitFor(() => expect(editor()).not.toBeInTheDocument());
      expect(screen.getByTestId("summary-drawer")).toHaveTextContent(shown);
    },
  );

  it("shows the server's rally when its edit is newer than the one on screen", async () => {
    const withLast = (last: ReturnType<typeof correctedAt>) => ({
      ...createScoredSet(13, 9),
      entries: [...createScoredSet(13, 9).entries.slice(0, -1), last],
    });
    answerTarget(() =>
      HttpResponse.json(
        withTarget(
          createScoredGame(withLast(correctedAt(2)) as never),
          0,
          21,
          null,
        ),
      ),
    );
    const { user } = await openRecordingPage(
      createScoredGame(
        withLast({
          ...correctedAt(1),
          away: { action: "block-fault" },
        }) as never,
      ),
    );
    await openEditor(user);
    await typeCustom(user, "21");
    await user.click(done());

    await waitFor(() => expect(editor()).not.toBeInTheDocument());
    expect(screen.getByTestId("summary-drawer")).toHaveTextContent("防守");
  });

  it("names a change of the winner of an older set without a target", async () => {
    const puts = answerTarget(() => HttpResponse.json(base));
    const older = {
      ...createScoredSet(25, 10, { win: false }),
      targetScore: undefined,
    };
    const { user } = await openRecordingPage(createScoredGame(older as never));
    await openEditor(user);
    await user.click(screen.getByRole("button", { name: "25 分" }));
    await user.click(done());

    const question = screen.getByRole("alertdialog", {
      name: "儲存並更改本局結果？",
    });
    expect(question).toHaveTextContent(/25.*勝方.*第 1 局.*10/);
    expect(
      within(question).getByRole("button", { name: "更改本局結果" }),
    ).toBeEnabled();
    expect(puts).toHaveLength(0);
  });

  it("returns to 完成 when a save confirmed in the question fails", async () => {
    answerTarget(() => HttpResponse.error());
    const { user } = await openRecordingPage(
      createScoredGame(createScoredSet(23, 10)),
    );
    await openEditor(user);
    await typeCustom(user, "21");
    await user.click(done());
    await user.click(screen.getByRole("button", { name: "結束第 1 局" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("連線異常");
    await waitFor(() => expect(done()).toHaveFocus());
  });

  it("keeps the input when saving fails and says so", async () => {
    answerTarget(() => HttpResponse.error());
    const { user } = await openRecordingPage(
      createScoredGame(createScoredSet(13, 9)),
    );
    await openEditor(user);
    await typeCustom(user, "21");

    await user.click(done());

    expect(await screen.findByRole("alert")).toHaveTextContent("連線異常");
    expect(screen.getByLabelText("目標分數自訂分數")).toHaveValue("21");
    await waitFor(() => expect(done()).toBeEnabled());
  });

  it("returns the focus to the field when a save sent from it fails", async () => {
    const answered = deferred();
    answerTarget(async () => {
      await answered.promise;
      return HttpResponse.error();
    });
    const { user } = await openRecordingPage(
      createScoredGame(createScoredSet(13, 9)),
    );
    await openEditor(user);
    await typeCustom(user, "21{Enter}");
    expect(done()).toBeDisabled();
    await user.tab();
    expect(editor()).toHaveFocus();
    answered.release();

    await waitFor(() => expect(done()).toBeEnabled());
    expect(screen.getByRole("alert")).toHaveTextContent("連線異常");
    expect(screen.getByLabelText("目標分數自訂分數")).toHaveFocus();
  });

  it("shows the target another person saved before replacing it", async () => {
    const game = createScoredGame(createScoredSet(13, 9));
    const puts = answerTarget(
      () =>
        HttpResponse.json(
          { code: "CONFLICT", reason: "TARGET_SCORE_CHANGED", current: 15 },
          { status: 409 },
        ),
      () => HttpResponse.json(withTarget(game, 0, 21, null)),
    );
    const { user } = await openRecordingPage(game);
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
    const { user } = await openRecordingPage(
      createScoredGame(createScoredSet(13, 9)),
    );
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
      ...createScoredGame(
        createScoredSet(21, 10, { targetScore: 21, win: true }),
        createScoredSet(25, 10, { win: true }),
      ),
      result: byScore(true),
    } as ScoredGame;
    const puts = answerTarget(() =>
      HttpResponse.json({ ...withTarget(decided, 0, 25, null), result: null }),
    );
    const { user } = await openOverviewPage(decided);

    await user.click(
      screen.getByRole("button", {
        name: /^第 1 局 (獲勝|落敗|已結束|進行中)/,
      }),
    );
    await user.click(await screen.findByRole("tab", { name: "本局設定" }));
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

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/game/game-1/sets/0/entry"),
    );
    expect(puts).toEqual([{ si: "0", body: { expected: 21, requested: 25 } }]);
  });

  it("starts a set with the chosen target, which survives a look at a player", async () => {
    const posts: unknown[] = [];
    server.use(
      http.post("/api/games/game-1/sets", async ({ request }) => {
        posts.push(await request.json());
        return HttpResponse.json(
          createScoredGame(createScoredSet(25, 10, { win: true })),
        );
      }),
    );
    const targetPuts = answerTarget(() => HttpResponse.json(base));
    const { user } = await openOverviewPage(
      createScoredGame(createScoredSet(25, 10, { win: true })),
    );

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
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/game/game-1/sets/1/entry"),
    );
  });
});

type Format = {
  maxSets: number;
  targetScore: number | null;
  decidingSetTargetScore: number;
};

const bestOf = (
  maxSets: number,
  targetScore = 25,
  decidingSetTargetScore = 15,
) => ({
  maxSets,
  targetScore,
  decidingSetTargetScore,
});

const withFormat = (
  game: ScoredGame,
  format: Format,
  win: boolean | null = null,
) =>
  ({
    ...game,
    result: byScore(win),
    info: { ...game.info, format },
  }) as unknown as ReturnType<typeof createScoredGame>;

const answerFormat = (...responders: (() => Response)[]) => {
  const puts: { expected: Format; requested: Format }[] = [];
  server.use(
    http.put("/api/games/game-1/format", async ({ request }) => {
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
  await user.click(screen.getByRole("button", { name: "比賽設定" }));
  await user.click(await formatRow());
};

describe("editing the match format", () => {
  it("saves the format with the values the editor was opened with", async () => {
    const game = withFormat(
      createScoredGame(createScoredSet(13, 9)),
      bestOf(3),
    );
    const puts = answerFormat(() =>
      HttpResponse.json(withFormat(game, bestOf(5, 21, 11))),
    );
    const { user } = await openRecordingPage(game);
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

  it("sends an unchanged format on 完成 and closes", async () => {
    const game = withFormat(
      createScoredGame(createScoredSet(13, 9)),
      bestOf(3),
    );
    const puts = answerFormat(() => HttpResponse.json(game));
    const { user } = await openRecordingPage(game);
    await openFormat(user);
    await user.click(done());

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "賽制" }),
      ).not.toBeInTheDocument(),
    );
    expect(puts).toEqual([{ expected: bestOf(3), requested: bestOf(3) }]);
  });

  it("asks for a deciding-set target only when the format has a deciding set", async () => {
    const game = withFormat(
      createScoredGame(createScoredSet(13, 9)),
      bestOf(3),
    );
    const puts = answerFormat(() =>
      HttpResponse.json(withFormat(game, bestOf(1))),
    );
    const { user } = await openRecordingPage(game);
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

  it("asks for a format first when an older match has another set count", async () => {
    const { user } = await openRecordingPage(
      withFormat(createScoredGame(createScoredSet(13, 9)), bestOf(4)),
    );
    await openFormat(user);

    expect(screen.getByText("請選擇賽制。")).toBeInTheDocument();
    expect(done()).toBeDisabled();
    expect(
      screen.queryByRole("group", { name: "決勝局目標分數" }),
    ).not.toBeInTheDocument();

    await user.click(format("BO5"));
    expect(points("決勝局目標分數").getByText("15 分")).toBeInTheDocument();
    expect(done()).toBeEnabled();
  });

  it("disables a format with fewer sets than have started and says why", async () => {
    const { user } = await openRecordingPage(
      withFormat(
        createScoredGame(
          createScoredSet(25, 10, { win: true }),
          createScoredSet(13, 9),
        ),
        bestOf(3),
      ),
      1,
    );
    await openFormat(user);

    expect(format(/^單局/)).toHaveAttribute("aria-disabled", "true");
    expect(format(/^單局/)).toHaveAccessibleDescription("已開始第 2 局");
    const puts = answerFormat(() =>
      HttpResponse.json(
        withFormat(
          createScoredGame(
            createScoredSet(25, 10, { win: true }),
            createScoredSet(13, 9),
          ),
          bestOf(5),
        ),
      ),
    );
    await user.click(format("BO5"));
    format(/^單局/).focus();
    await user.keyboard("{Enter}");
    expect(format("BO5")).toHaveAttribute("aria-pressed", "true");
    expect(puts).toEqual([]);

    expect(format("BO3")).toBeEnabled();
    expect(format("BO5")).toBeEnabled();
  });

  it("asks before a shorter format decides the match", async () => {
    const game = withFormat(
      createScoredGame(
        createScoredSet(25, 10, { win: true }),
        createScoredSet(10, 25, { win: false }),
        createScoredSet(25, 20, { win: true }),
      ),
      bestOf(5),
    );
    const puts = answerFormat(() =>
      HttpResponse.json(withFormat(game, bestOf(3), true)),
    );
    const { user } = await openRecordingPage(game, 2);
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
    await user.click(format("新的一局"));
    expect(
      screen.getByRole("alertdialog", {
        name: "要新增第 4 局，並改成不限局數嗎？",
      }),
    ).toBeInTheDocument();
  });

  it("shows the format another person saved before replacing it", async () => {
    const game = withFormat(
      createScoredGame(createScoredSet(13, 9)),
      bestOf(3),
    );
    const puts = answerFormat(() =>
      HttpResponse.json(
        { code: "CONFLICT", reason: "FORMAT_CHANGED", current: bestOf(5, 21) },
        { status: 409 },
      ),
    );
    const { user } = await openRecordingPage(game);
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
    const game = withFormat(createScoredGame(createScoredSet(13, 9)), {
      maxSets: 3,
      decidingSetTargetScore: 15,
    } as Format);
    const puts = answerFormat(() =>
      HttpResponse.json(withFormat(game, bestOf(5))),
    );
    const { user } = await openRecordingPage(game);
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
  it.each([
    [
      "while a set is still in progress",
      createScoredGame(createScoredSet(13, 9)),
      "第 1 局還在進行中，要直接新增第 2 局嗎？",
    ],
    [
      "when the format has no further set",
      withFormat(createScoredGame(createScoredSet(13, 9)), bestOf(1)),
      "要新增第 2 局，並改成不限局數嗎？",
    ],
    [
      "when the sets have decided the match",
      createScoredGame(
        createScoredSet(25, 10, { win: true }),
        createScoredSet(25, 20, { win: true }),
      ),
      /^比賽已經分出勝負（ ?2：0 ?），還要新增第 3 局嗎？$/,
    ],
  ])("ask first %s", async (_label, game, question) => {
    const { user } = await openOverviewPage(game);

    await user.click(format("新增一局"));

    const asked = screen.getByRole("alertdialog", { name: question });
    await user.click(within(asked).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(asked).not.toBeInTheDocument());
  });
});

describe("playing without a set limit", () => {
  it("offers the format without a deciding set and saves it as no set count", async () => {
    const game = withFormat(
      createScoredGame(createScoredSet(13, 9)),
      bestOf(3),
    );
    const puts = answerFormat(() => HttpResponse.json(game));
    const { user } = await openRecordingPage(game);
    await openFormat(user);

    await user.click(format("不限局數"));

    expect(
      screen.queryByLabelText("決勝局目標分數自訂分數"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "決勝局目標分數" }),
    ).not.toBeInTheDocument();
    await user.click(done());
    await waitFor(() =>
      expect(puts).toEqual([
        expect.objectContaining({
          requested: expect.objectContaining({ maxSets: null }),
        }),
      ]),
    );
  });
});
