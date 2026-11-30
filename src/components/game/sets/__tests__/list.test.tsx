import { SetsList } from "@/components/game/sets/list";
import { gameActions } from "@/lib/features/game/game-slice";
import { game, rally } from "@test/support/fixtures/editing-game";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import { renderGame } from "@test/support/react/render-game";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

const [firstSet] = game.sets;
const finishedGame = {
  ...game,
  info: { ...game.info, scoring: { setCount: 1, decidingSetPoints: 2 } },
  sets: [
    {
      ...firstSet!,
      entries: [{ ...rally, home: { ...rally.home, score: 2 } }],
    },
  ],
};

describe("SetsList entry editing", () => {
  it("shows the entry list when opening a set with a stale edit draft", async () => {
    const user = userEvent.setup();
    const { gameLoaded, store } = renderGame(
      <PendingWritesOwner>
        <SetsList gameId={finishedGame.id} />
      </PendingWritesOwner>,
      finishedGame,
      { editingEntryIndex: 0 },
    );
    act(() => store.dispatch(gameActions.editWriteStaged(rally.id)));
    await gameLoaded();

    await user.click(await screen.findByText("第 1 局"));
    await user.click(await screen.findByRole("button", { name: "查看紀錄" }));

    expect(
      await screen.findByRole("dialog", { name: "第 1 局逐球記錄" }),
    ).toBeVisible();
    expect(store.getState().game.editing.editWriteKey).toBeNull();
  });

  it("opens the editor for a recorded entry of a finished set", async () => {
    const user = userEvent.setup();
    const { gameLoaded } = renderGame(
      <PendingWritesOwner>
        <SetsList gameId={finishedGame.id} />
      </PendingWritesOwner>,
      finishedGame,
    );
    await gameLoaded();

    await user.click(await screen.findByText("第 1 局"));
    await user.click(await screen.findByRole("button", { name: "查看紀錄" }));
    const [entry] = await screen.findAllByText("發球");
    fireEvent.click(entry!);

    expect(await screen.findByText("編輯逐球紀錄")).toBeInTheDocument();
  });

  it("returns to the set's entry list when the editor closes", async () => {
    const user = userEvent.setup();
    const { gameLoaded, store } = renderGame(
      <PendingWritesOwner>
        <SetsList gameId={finishedGame.id} />
      </PendingWritesOwner>,
      finishedGame,
    );
    await gameLoaded();

    await user.click(await screen.findByText("第 1 局"));
    await user.click(await screen.findByRole("button", { name: "查看紀錄" }));
    const [entry] = await screen.findAllByText("發球");
    fireEvent.click(entry!);
    fireEvent.click(await screen.findByRole("button", { name: "關閉" }));

    await waitFor(() =>
      expect(screen.queryByText("編輯逐球紀錄")).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("dialog", { name: "第 1 局逐球記錄" }),
    ).toBeVisible();
    expect(store.getState().game.editing.entryDraft.id).toBe("");
  });
});
