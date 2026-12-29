import { GamePanel } from "@/components/game/panel";
import { Toaster } from "@/components/ui/toaster";
import { gameActions } from "@/lib/features/game/game-slice";
import { game } from "@test/support/fixtures/editing-game";
import { renderEditingGame } from "@test/support/react/render-editing-game";
import { renderGame } from "@test/support/react/render-game";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";

const moveButton = (outcome: "win" | "loss") =>
  screen
    .getAllByRole("button", { name: /攻擊|發球|接發|攔網/ })
    .find((button) => button.getAttribute("data-move-outcome") === outcome)!;

const renderEditingPanel = () =>
  renderEditingGame(
    <>
      <Toaster />
      <GamePanel gameId="game-1" mode="editing" />
    </>,
  );

describe("OursMoves while editing a rally the home side won", () => {
  it("does not switch the rally to a move the home side loses with, and says why", async () => {
    const { store, gameLoaded } = renderEditingPanel();
    await gameLoaded();
    act(() => {
      store.dispatch(gameActions.setPanel({ mode: "editing", panel: "home" }));
    });
    await screen.findAllByRole("button", { name: /攻擊|發球|接發|攔網/ });
    const before = store.getState().game.editing.entryDraft;

    fireEvent.click(moveButton("loss"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "目前無法變更這一球的得分方",
    );
    expect(store.getState().game.editing.entryDraft).toEqual(before);
  });

  it("still lets the move change to another one the home side wins with", async () => {
    const { store, gameLoaded } = renderEditingPanel();
    await gameLoaded();
    act(() => {
      store.dispatch(gameActions.setPanel({ mode: "editing", panel: "home" }));
    });
    await screen.findAllByRole("button", { name: /攻擊|發球|接發|攔網/ });
    const winMoves = screen
      .getAllByRole("button", { name: /攻擊|發球|接發|攔網/ })
      .filter((b) => b.getAttribute("data-move-outcome") === "win");

    fireEvent.click(winMoves.find((b) => b.textContent === "攻擊")!);

    await waitFor(() =>
      expect(store.getState().game.editing.entryDraft.choice).toEqual({
        side: "home",
        action: "attack-point",
      }),
    );
    expect(store.getState().game.editing.status.panel).toBe("away");
  });
});

describe("OursMoves without a player", () => {
  it("offers the six faults of the opponent", async () => {
    const { gameLoaded } = renderGame(
      <GamePanel gameId="game-1" mode="general" />,
      game,
    );
    await gameLoaded();

    expect(
      screen
        .getAllByRole("button", { name: /^對方.+失誤$/ })
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual([
      "對方發球失誤",
      "對方攔網失誤",
      "對方攻擊失誤",
      "對方防守失誤",
      "對方二傳失誤",
      "對方輪轉失誤",
    ]);
  });
});

describe("OursMoves for the selected player", () => {
  it.each([
    ["back", 1, "發球", "攔網"],
    ["front", 2, "攔網", "發球"],
  ])(
    "offers a %s-row player their own row's moves only",
    async (_row, zone, offered, withheld) => {
      const { store, gameLoaded } = renderGame(
        <GamePanel gameId="game-1" mode="general" />,
        game,
      );
      await gameLoaded();

      act(() => {
        store.dispatch(
          gameActions.setEntryDraftPlayer({ mode: "general", id: "p1", zone }),
        );
      });

      expect(
        await screen.findAllByRole("button", { name: offered }),
      ).not.toHaveLength(0);
      expect(
        screen.queryByRole("button", { name: withheld }),
      ).not.toBeInTheDocument();
    },
  );
});
