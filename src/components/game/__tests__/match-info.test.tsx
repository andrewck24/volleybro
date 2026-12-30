import GameOverview from "@/components/game/overview";
import { GameHistory } from "@/components/home/game-history";
import { Toaster } from "@/components/ui/toaster";
import {
  createScoredGame,
  createScoredSet,
} from "@test/support/fixtures/scored-game";
import { server } from "@test/support/msw/server";
import { openRecordingPage } from "@test/support/react/open-game-page";
import { renderGame } from "@test/support/react/render-game";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useEffect } from "react";
import { useSWRConfig } from "swr";

vi.mock("next/navigation", () => ({
  usePathname: () => "/game/game-1",
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}));

it("sends the change even when the browser reports offline, keeps the editor when the request fails and asks before discarding", async () => {
  const game = createScoredGame(createScoredSet(13, 9));
  const writes: unknown[] = [];
  server.use(
    http.get("/api/teams/team-1/players", () => HttpResponse.json([])),
    http.patch("/api/games/game-1", async ({ request }) => {
      writes.push(await request.json());
      return HttpResponse.error();
    }),
  );
  const { user } = await openRecordingPage(game);
  await user.click(screen.getByRole("button", { name: "比賽設定" }));
  await user.click(await screen.findByRole("button", { name: /^隊伍資訊/ }));
  const dialog = screen.getByRole("dialog", { name: "隊伍資訊" });
  const editor = within(dialog);
  const nickname = editor.getByLabelText("對手簡稱");
  await user.type(nickname, "山城排球隊");
  expect(nickname).toBeInvalid();
  expect(editor.getByRole("button", { name: "完成" })).toBeDisabled();
  await user.clear(nickname);
  await user.type(nickname, "山城排球");
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  try {
    await user.click(editor.getByRole("button", { name: "完成" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("連線異常");
  } finally {
    online.mockRestore();
  }
  expect(dialog).toBeVisible();
  expect(nickname).toHaveValue("山城排球");
  expect(editor.getByRole("button", { name: "完成" })).toBeEnabled();
  expect(writes).toEqual([{ awayNickname: "山城排球" }]);
  await user.click(editor.getByRole("button", { name: "取消" }));
  const question = await screen.findByRole("alertdialog", {
    name: "要捨棄這次修改嗎？",
  });
  expect(within(question).getByText("這次修改尚未儲存。")).toBeVisible();
  await user.click(within(question).getByRole("button", { name: "捨棄修改" }));
  await waitFor(() => expect(nickname).not.toBeInTheDocument());
});

let revalidateGame: () => Promise<unknown>;
const RevalidateGame = () => {
  const { mutate } = useSWRConfig();
  useEffect(() => {
    revalidateGame = () => mutate("/api/games/game-1");
  }, [mutate]);
  return null;
};

it("sends only what was changed in the editor after the match is updated elsewhere", async () => {
  const game = createScoredGame();
  let served = game;
  const writes: unknown[] = [];
  server.use(
    http.get("/api/teams/team-1/players", () => HttpResponse.json([])),
    http.patch("/api/games/game-1", async ({ request }) => {
      writes.push(await request.json());
      return HttpResponse.json(served);
    }),
  );
  const view = renderGame(
    <>
      <GameOverview gameId={game.id} />
      <RevalidateGame />
    </>,
    game,
  );
  server.use(http.get("/api/games/game-1", () => HttpResponse.json(served)));
  await view.gameLoaded();
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "比賽設定" }));
  await user.click(await screen.findByRole("button", { name: /^隊伍資訊/ }));
  const editor = within(screen.getByRole("dialog", { name: "隊伍資訊" }));
  await user.type(editor.getByLabelText("對手簡稱"), "山城");

  served = {
    ...game,
    teams: {
      ...game.teams,
      home: { ...game.teams.home, name: "海風市排球隊" },
    },
  };
  await act(() => revalidateGame());
  await screen.findAllByText("海風市排球隊");
  await user.click(editor.getByRole("button", { name: "完成" }));

  await waitFor(() => expect(writes).toEqual([{ awayNickname: "山城" }]));
  expect(await screen.findByText("已儲存")).toBeVisible();
});

it("refreshes the cached home match name, date and short name while the home list is unmounted", async () => {
  const game = createScoredGame();
  game.info.name = "週末練球";
  const oldDate = "2026-12-27T00:00:00.000Z";
  game.info.time = { date: new Date(oldDate) };
  const saved = {
    ...game,
    info: { ...game.info, name: "城市盃", time: {} },
    teams: {
      ...game.teams,
      away: { ...game.teams.away, nickname: "山城排球" },
    },
  };
  const score = { sets: 0, scores: [] };
  const cached = {
    ...game,
    isEarly: false,
    teams: {
      home: { ...game.teams.home, ...score },
      away: { ...game.teams.away, ...score },
    },
  };
  const writes: unknown[] = [];
  server.use(
    http.get("/api/games", () =>
      HttpResponse.json({
        gameSummaries: [cached],
        hasMore: false,
        lastId: game.id,
      }),
    ),
    http.patch("/api/games/game-1", async ({ request }) => {
      writes.push(await request.json());
      return HttpResponse.json(saved);
    }),
  );
  const list = (
    <GameHistory teamId={game.teamId} isLoading={false} refreshError={null} />
  );
  const view = renderGame(list, game);
  expect(await screen.findByText("週末練球")).toBeVisible();
  const user = userEvent.setup();

  view.rerender(
    <>
      <GameOverview gameId={game.id} />
      <Toaster />
    </>,
  );
  await user.click(await screen.findByRole("button", { name: "比賽設定" }));
  await user.click(
    await screen.findByRole("button", { name: /^比賽名稱與日期/ }),
  );
  const editor = within(screen.getByRole("dialog", { name: "比賽名稱與日期" }));
  const name = editor.getByLabelText("比賽名稱");
  await user.clear(name);
  await user.type(name, "城市盃");
  await user.click(editor.getByLabelText("比賽日期"));
  await user.click(await screen.findByRole("button", { name: "清除日期" }));
  await user.click(editor.getByRole("button", { name: "完成" }));
  expect(
    await screen.findByRole("button", { name: "比賽名稱與日期 城市盃" }),
  ).toBeVisible();
  expect(writes).toEqual([{ name: "城市盃", date: null }]);

  view.rerender(list);
  expect(await screen.findByText("城市盃")).toBeVisible();
  expect(screen.getByText("no date")).toBeVisible();
  expect(screen.getByText("山城排球")).toBeVisible();
});
