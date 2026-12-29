import GameOverview from "@/components/game/overview";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import { gameActions } from "@/lib/features/game/game-slice";
import { game, rally } from "@test/support/fixtures/editing-game";
import { rallyTo } from "@test/support/fixtures/rallies";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import { renderGame } from "@test/support/react/render-game";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next/navigation", () => ({
  usePathname: () => "/game/game-1",
  useRouter: () => ({ push: vi.fn() }),
}));

const [firstSet] = game.sets;
const finishedGame = {
  ...game,
  sets: [
    {
      ...firstSet!,
      targetScore: 2,
      entries: [rally, rallyTo(2, 0)],
    },
  ],
};

describe("SetsList entry editing", () => {
  it("shows the entry list when opening a set with a stale edit draft", async () => {
    const user = userEvent.setup();
    const { gameLoaded, store } = renderGame(
      <PendingWritesOwner>
        <GameOverview gameId={finishedGame.id} />
      </PendingWritesOwner>,
      finishedGame,
      { editingEntryIndex: 0 },
    );
    act(() => store.dispatch(gameActions.editWriteStaged(rally.id)));
    await gameLoaded();

    await user.click(
      await screen.findByRole("button", {
        name: /^第 1 局 (獲勝|落敗|已結束|進行中)/,
      }),
    );

    expect(
      await screen.findByRole("dialog", { name: /^第 1 局 ·/ }),
    ).toBeVisible();
    expect(store.getState().game.editing.editWriteKey).toBeNull();
  });

  it("opens the editor for a recorded entry of a finished set", async () => {
    const user = userEvent.setup();
    const { gameLoaded } = renderGame(
      <PendingWritesOwner>
        <GameOverview gameId={finishedGame.id} />
      </PendingWritesOwner>,
      finishedGame,
    );
    await gameLoaded();

    await user.click(
      await screen.findByRole("button", {
        name: /^第 1 局 (獲勝|落敗|已結束|進行中)/,
      }),
    );
    const [entry] = await screen.findAllByText("發球");
    fireEvent.click(entry!);

    expect(await screen.findByText("編輯逐球紀錄")).toBeInTheDocument();
  });

  it("shows another recorder’s unsent rally without opening its editor", async () => {
    const user = userEvent.setup();
    const { gameLoaded, store } = renderGame(
      <PendingWritesOwner>
        <GameOverview gameId={finishedGame.id} />
      </PendingWritesOwner>,
      finishedGame,
    );
    act(() =>
      store.dispatch(
        pendingWritesActions.enqueued({
          gameId: finishedGame.id,
          setIndex: 0,
          userId: "another",
          entry: {
            ...finishedGame.sets[0]!.entries[0]!,
            at: "2026-01-01T10:00:00.000Z",
          },
        }),
      ),
    );
    await gameLoaded();
    await user.click(
      await screen.findByRole("button", {
        name: /^第 1 局 (獲勝|落敗|已結束|進行中)/,
      }),
    );
    const [entry] = await screen.findAllByText("發球");
    fireEvent.click(entry!);

    expect(screen.getByRole("dialog", { name: /^第 1 局 ·/ })).toBeVisible();
    expect(screen.queryByText("編輯逐球紀錄")).not.toBeInTheDocument();
  });

  it("returns to the set's entry list when the editor closes", async () => {
    const user = userEvent.setup();
    const { gameLoaded, store } = renderGame(
      <PendingWritesOwner>
        <GameOverview gameId={finishedGame.id} />
      </PendingWritesOwner>,
      finishedGame,
    );
    await gameLoaded();

    await user.click(
      await screen.findByRole("button", {
        name: /^第 1 局 (獲勝|落敗|已結束|進行中)/,
      }),
    );
    const [entry] = await screen.findAllByText("發球");
    fireEvent.click(entry!);
    fireEvent.click(await screen.findByRole("button", { name: "關閉" }));

    await waitFor(() =>
      expect(screen.queryByText("編輯逐球紀錄")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("dialog", { name: /^第 1 局 ·/ })).toBeVisible();
    expect(store.getState().game.editing.entryDraft.id).toBe("");
  });
});

it("starts each finished set window on its records and shares the three settings", async () => {
  const match = {
    ...finishedGame,
    sets: [finishedGame.sets[0]!, finishedGame.sets[0]!],
  };
  const user = userEvent.setup();
  renderGame(
    <PendingWritesOwner>
      <GameOverview gameId={match.id} />
    </PendingWritesOwner>,
    match,
  );
  const first = await screen.findByRole("button", { name: /^第 1 局 獲勝/ });
  first.focus();
  await user.keyboard("{Enter}");
  expect(
    screen.getByRole("tab", { name: "逐球紀錄", selected: true }),
  ).toBeVisible();

  await user.click(screen.getByRole("tab", { name: "本局設定" }));
  const settings = within(screen.getByRole("tabpanel", { name: "本局設定" }));
  expect(settings.getByRole("button", { name: /^目標分數/ })).toBeVisible();
  expect(
    settings.getByRole("button", { name: /^先發陣容與發球權/ }),
  ).toBeVisible();
  expect(settings.getByRole("button", { name: /^本局結果/ })).toBeVisible();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(first).toHaveFocus());

  await user.click(screen.getByRole("button", { name: /^第 2 局 獲勝/ }));
  expect(screen.getByRole("dialog", { name: /^第 2 局 ·/ })).toBeVisible();
  expect(
    screen.getByRole("tab", { name: "逐球紀錄", selected: true }),
  ).toBeVisible();
});
