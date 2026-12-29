import type { Game } from "@/entities/game";
import { useSubstitutes } from "@/lib/features/game/hooks/use-substitutes";
import {
  createLineupGame,
  homeRally,
  type Swap,
} from "@test/support/fixtures/lineup-game";
import { renderGameHook } from "@test/support/react/render-game";
import { waitFor } from "@testing-library/react";

const renderSubstitutes = (
  game: Game,
  selectedPlayerId: string | undefined,
  editingEntryIndex?: number,
) =>
  renderGameHook(
    game,
    (store) => {
      const { game: state } = store.getState();
      const mode = editingEntryIndex === undefined ? "general" : "editing";
      return useSubstitutes(game.id, {
        setIndex: state.setIndex,
        entryIndex: state[mode].status.entryIndex,
        entryDraft: state[mode].entryDraft,
      });
    },
    { editingEntryIndex, selectedPlayerId },
  );

const numbers = (players: { number?: number }[]) =>
  players.map((p) => p.number).sort((a, b) => (a ?? 0) - (b ?? 0));

const settled = async (result: { current: unknown[] }, expected: number[]) =>
  waitFor(() =>
    expect(numbers(result.current as { number?: number }[])).toEqual(
      [...expected].sort((a, b) => a - b),
    ),
  );

const rallies = (count: number) =>
  Array.from({ length: count }, (_, seq) => homeRally(true, seq));

describe("useSubstitutes", () => {
  it("offers nobody until the game has loaded", () => {
    const { result } = renderSubstitutes(createLineupGame(), "p1");

    expect(result.current).toEqual([]);
  });

  describe("while recording (general mode)", () => {
    it("offers every bench player to a starter who has not been replaced", async () => {
      const { result } = renderSubstitutes(
        createLineupGame({ entries: rallies(2) }),
        "p1",
      );

      await settled(result, [11, 12]);
    });

    it("does not offer a bench player who already replaced another starter", async () => {
      const game = createLineupGame({
        entries: rallies(2),
        swaps: [
          [1, "s2", "p3"],
          [2, "p3", "s2"],
        ],
      });
      const { result } = renderSubstitutes(game, "p1");

      await settled(result, [11]);
    });

    it("lets a replacement swap back only with the starter they replaced", async () => {
      const game = createLineupGame({
        entries: rallies(2),
        swaps: [[1, "s1", "p2"]],
      });
      const { result } = renderSubstitutes(game, "s1");

      await settled(result, [2]);
    });

    it("lets a replacement who entered at the set's first entry swap back only with the starter", async () => {
      const game = createLineupGame({
        entries: rallies(2),
        swaps: [[0, "s1", "p2"]],
      });
      const { result } = renderSubstitutes(game, "s1");

      await settled(result, [2]);
    });

    it("offers nobody once the position has used both substitutions", async () => {
      const game = createLineupGame({
        entries: rallies(2),
        swaps: [
          [1, "s1", "p2"],
          [2, "p2", "s1"],
        ],
      });
      const { result, gameLoaded } = renderSubstitutes(game, "p2");

      await gameLoaded();
      expect(result.current).toEqual([]);
    });

    it("offers every bench player when no starter is selected", async () => {
      const { result } = renderSubstitutes(
        createLineupGame({ entries: rallies(2) }),
        "nobody",
      );

      await settled(result, [11, 12]);
    });
  });

  describe("while editing an earlier entry", () => {
    const edit = (
      swaps: Swap[],
      selectedPlayerId: string | undefined,
      entryIndex: number,
    ) =>
      renderSubstitutes(
        createLineupGame({ entries: rallies(6), swaps }),
        selectedPlayerId,
        entryIndex,
      );

    it("offers every bench player before any substitution", async () => {
      const { result } = edit([], "p1", 2);

      await settled(result, [11, 12]);
    });

    it("offers nobody for a player who is not in the lineup", async () => {
      const { result, gameLoaded } = edit([], "nobody", 2);

      await gameLoaded();
      expect(result.current).toEqual([]);
    });

    it("finds the position through the replacement who was on court", async () => {
      const { result } = edit(
        [
          [1, "s1", "p2"],
          [3, "p2", "s1"],
        ],
        "s1",
        2,
      );

      await settled(result, [2]);
    });

    it("lets the starter come back on, alongside the bench, before the replacement arrived", async () => {
      const { result } = edit([[4, "s1", "p2"]], "p2", 2);

      await settled(result, [11, 12]);
    });

    it("lets the starter come back on when editing the first entry, where the replacement arrived", async () => {
      const { result } = edit([[0, "s1", "p2"]], undefined, 0);

      await settled(result, [11, 12]);
    });

    it("offers the replacement, not the starter, when editing the entry they went on in after swapping back", async () => {
      const { result } = edit(
        [
          [1, "s1", "p2"],
          [4, "p2", "s1"],
        ],
        undefined,
        1,
      );

      await settled(result, [11, 12]);
    });

    it("lets a replacement swap back only with the starter they replaced", async () => {
      const { result } = edit([[1, "s1", "p2"]], "s1", 3);

      await settled(result, [2]);
    });

    it("lets a replacement who is already off swap only with the starter", async () => {
      const { result } = edit(
        [
          [1, "s1", "p2"],
          [4, "p2", "s1"],
        ],
        "p2",
        2,
      );

      await settled(result, [2]);
    });

    it("offers nobody once the position had used both substitutions by then", async () => {
      const { result, gameLoaded } = edit(
        [
          [1, "s1", "p2"],
          [2, "p2", "s1"],
        ],
        "p2",
        4,
      );

      await gameLoaded();
      expect(result.current).toEqual([]);
    });

    it("reads the marks as entry seq, which need not equal the entry's position", async () => {
      const entries = [10, 11, 12, 13, 14, 15].map((seq) =>
        homeRally(true, seq),
      );
      const { result } = renderSubstitutes(
        createLineupGame({
          entries,
          swaps: [
            [11, "s1", "p2"],
            [13, "p2", "s1"],
          ],
        }),
        "s1",
        2,
      );

      await settled(result, [2]);
    });
  });
});
