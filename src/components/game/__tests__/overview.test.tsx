import { deferred } from "@test/support/gates";
import { answerEntries, type EntryPut } from "@test/support/msw/entries";
import {
  createScoredGame,
  createScoredSet,
} from "@test/support/fixtures/scored-game";
import { openOverviewPage } from "@test/support/react/open-game-page";
import { move, tap } from "@test/support/react/record-rally";
import { server } from "@test/support/msw/server";
import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";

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
  const game = createScoredGame(createScoredSet(13, 9));
  game.info.format.maxSets = null;
  const { user } = await openOverviewPage(game);

  const row = screen.getByRole("button", { name: /第 1 局.*進行中.*13：9/ });
  const scoreCard = within(screen.getByRole("region", { name: "比賽比分" }));
  expect(scoreCard.getByRole("button", { name: "結束比賽" })).toBeVisible();
  expect(scoreCard.getByRole("button", { name: "新增一局" })).toBeVisible();
  expect(screen.getByText("全場數據")).toBeVisible();
  row.focus();
  await user.keyboard("{Enter}");
  expect(push).toHaveBeenCalledWith("/game/game-1/sets/0/entry");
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

describe("giving the last rally of a finished set to the other side", () => {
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
    action: "恢復第 1 局",
  };

  const openLastRally = async (
    { game, setIndex }: typeof FIRST_SET,
    respond: Parameters<typeof answerEntries>[0],
  ) => {
    const puts = answerEntries(respond);
    const { user } = await openOverviewPage(game());
    push.mockClear();
    await user.click(
      screen.getByRole("button", {
        name: new RegExp(`^第 ${setIndex + 1} 局 獲勝`),
      }),
    );
    await user.click(
      await screen.findByText("2", { selector: "[data-score-badge]" }),
    );
    const editor = await screen.findByRole("dialog", { name: "編輯逐球紀錄" });
    await tap("我方得失分紀錄");
    return { puts, user, editor };
  };

  const confirmReopening = async (
    respond: Parameters<typeof answerEntries>[0],
    edited = FIRST_SET,
  ) => {
    const { puts, user, editor } = await openLastRally(edited, respond);
    await move("loss", "攻擊");
    await tap("對方攔網");
    await user.click(within(editor).getByTestId("preview-trigger"));
    const question = await screen.findByRole("alertdialog", {
      name: `儲存並${edited.action}？`,
    });
    await user.click(
      within(question).getByRole("button", { name: edited.action }),
    );
    await waitFor(() => expect(puts).toHaveLength(1));
    return { puts, user, editor, question };
  };

  it.each([
    ["the set", FIRST_SET],
    ["the set and the match", LAST_SET],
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
      expect(question).not.toBeInTheDocument();
    },
  );

  it("stays in the editor after a refusal, until a second attempt is saved", async () => {
    const gate = deferred();
    const { puts, user, editor, question } = await confirmReopening(
      async (put, attempt) => {
        if (attempt === 1)
          return HttpResponse.json({ code: "VALIDATION" }, { status: 400 });
        await gate.promise;
        return saved(put);
      },
    );
    await waitFor(() => expect(question).not.toBeInTheDocument());
    expect(editor).toBeVisible();

    await user.click(within(editor).getByRole("img", { name: "送出" }));
    await waitFor(() => expect(puts).toHaveLength(2));
    expect(push).not.toHaveBeenCalled();

    gate.release();

    await waitFor(() => expect(push).toHaveBeenCalledWith(recordingPage(0)));
  });

  it("opens the recording page only once a retry in the background is saved", async () => {
    const gate = deferred();
    const { puts, question } = await confirmReopening(async (put, attempt) => {
      if (attempt <= 3)
        return HttpResponse.json({ code: "UNKNOWN" }, { status: 503 });
      await gate.promise;
      return saved(put);
    });
    await waitFor(() => expect(question).not.toBeInTheDocument(), slowly);
    await waitFor(() => expect(puts).toHaveLength(4), slowly);
    expect(push).not.toHaveBeenCalled();

    gate.release();

    await waitFor(() => expect(push).toHaveBeenCalledWith(recordingPage(0)));
  }, 12000);

  it("stays on the overview when the match was ended by hand", async () => {
    const { editor } = await confirmReopening(saved, HAND_ENDED_MATCH);

    await waitFor(() => expect(editor).not.toBeInTheDocument());
    expect(push).not.toHaveBeenCalled();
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
