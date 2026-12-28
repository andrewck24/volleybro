import { deferred } from "@test/support/gates";
import {
  game as editingGame,
  rally,
} from "@test/support/fixtures/editing-game";
import { answerEntries } from "@test/support/msw/entries";
import {
  createScoredGame,
  createScoredSet,
} from "@test/support/fixtures/scored-game";
import { openOverviewPage } from "@test/support/react/open-game-page";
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
  game.info.scoring.setCount = null;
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
  game.info.scoring.setCount = null;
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
  const requested = { setCount: 5, targetScore: 25, decidingSetPoints: 15 };
  const writes: unknown[] = [];
  server.use(
    http.put("/api/games/game-1/scoring", async ({ request }) => {
      writes.push(await request.json());
      return HttpResponse.json({
        ...game,
        info: { ...game.info, scoring: requested },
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

it.each([
  { saved: true, nextSetFinished: true, retry: false },
  { saved: false, nextSetFinished: true, retry: false },
  { saved: true, nextSetFinished: false, retry: false },
  { saved: true, nextSetFinished: false, retry: true },
])(
  "keeps confirmation busy until a reopen edit finishes (saved=$saved, next set finished=$nextSetFinished, retry=$retry)",
  async ({ saved, nextSetFinished, retry }) => {
    const gate = deferred();
    const retryGate = deferred();
    const first = {
      ...editingGame.sets[0]!,
      targetScore: 25,
      result: { winner: "home" as const, endedBy: "score" as const },
      entries: [
        {
          ...rally,
          id: "e0",
          home: { ...rally.home, score: 24 },
          away: { ...rally.away, score: 20 },
        },
        {
          ...rally,
          seq: 1,
          home: { ...rally.home, score: 25 },
          away: { ...rally.away, score: 20 },
        },
      ],
    };
    const game = {
      ...editingGame,
      info: {
        ...editingGame.info,
        scoring: { setCount: 3, targetScore: 25, decidingSetPoints: 15 },
      },
      sets: [
        first,
        createScoredSet(nextSetFinished ? 25 : 15, 10, {
          win: nextSetFinished ? true : null,
        }),
      ],
      result: nextSetFinished
        ? { winner: "home" as const, endedBy: "score" as const }
        : null,
    };
    const puts = answerEntries(async (put, attempt) => {
      await gate.promise;
      if (retry && attempt <= 3)
        return HttpResponse.json({ code: "UNKNOWN" }, { status: 503 });
      if (retry) await retryGate.promise;
      return saved
        ? HttpResponse.json({ entries: put.body })
        : HttpResponse.json({ code: "VALIDATION" }, { status: 400 });
    });
    const { user } = await openOverviewPage(game as never);
    push.mockClear();
    await user.click(screen.getByRole("button", { name: /^第 1 局 獲勝/ }));
    await user.click(
      await screen.findByText("25", { selector: "[data-score-badge]" }),
    );
    const editor = await screen.findByRole("dialog", { name: "編輯逐球紀錄" });
    await user.click(
      within(editor).getByRole("button", { name: "我方得失分紀錄" }),
    );
    await user.click(
      within(editor).getAllByRole("button", { name: "攻擊" })[1]!,
    );
    await user.click(
      within(editor).getAllByRole("button", { name: /^對方/ })[0]!,
    );
    await user.click(within(editor).getByTestId("preview-trigger"));
    const action = nextSetFinished ? "恢復比賽" : "恢復第 1 局";
    const question = await screen.findByRole("alertdialog", {
      name: `儲存並${action}？`,
    });
    await user.click(within(question).getByRole("button", { name: action }));
    await waitFor(() => expect(puts).toHaveLength(1));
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
    await waitFor(() => expect(question).not.toBeInTheDocument(), {
      timeout: 5000,
    });
    if (retry) {
      expect(push).not.toHaveBeenCalled();
      await waitFor(() => expect(puts).toHaveLength(4), { timeout: 5000 });
      retryGate.release();
      await waitFor(() =>
        expect(push).toHaveBeenCalledWith("/game/game-1/sets/0/entry"),
      );
    } else if (saved) {
      expect(push).toHaveBeenCalledWith("/game/game-1/sets/0/entry");
    } else {
      expect(push).not.toHaveBeenCalled();
      expect(editor).toBeVisible();
    }
    expect(puts).toHaveLength(retry ? 4 : 1);
  },
  12000,
);
