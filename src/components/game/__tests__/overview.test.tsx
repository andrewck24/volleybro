import {
  createScoredGame,
  createScoredSet,
} from "@test/support/fixtures/scored-game";
import { openOverviewPage } from "@test/support/react/open-game-page";
import { server } from "@test/support/msw/server";
import { screen, within } from "@testing-library/react";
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

it("shows full team names and saves the format from settings before the first set", async () => {
  const game = createScoredGame();
  const home = "Northwestern University Volleyball Club";
  const away = "國立臺北科技大學資訊工程系排球隊";
  game.teams.home.name = home;
  game.teams.away.name = away;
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
  expect(settings.getByText(`${home} vs. ${away}`)).toBeVisible();
  expect(settings.getByRole("button", { name: /^結束比賽/ })).toBeVisible();
  await user.click(settings.getByRole("button", { name: /^賽制/ }));
  await user.click(screen.getByRole("button", { name: "BO5" }));
  await user.click(screen.getByRole("button", { name: "完成" }));

  expect(
    await settings.findByRole("button", { name: /^賽制 BO5/ }),
  ).toBeVisible();
  expect(writes).toEqual([expect.objectContaining({ requested })]);
});
