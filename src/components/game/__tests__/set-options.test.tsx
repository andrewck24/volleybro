import Game from "@/components/game";
import { SetsList } from "@/components/game/sets/list";
import { EntryType } from "@/entities/game";
import { Position } from "@/entities/team";
import { lineupActions } from "@/lib/features/team/lineup-slice";
import { LineupOptionMode } from "@/lib/features/team/types";
import { createGame } from "@test/support/fixtures/entities";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import { renderGame } from "@test/support/react/render-game";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { useSWRConfig, type ScopedMutator } from "swr";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

const baseGame = createGame();
const [baseSet] = baseGame.sets;

const setWith = (...substitutes: string[]) => ({
  ...baseSet!,
  options: { serve: "home" as const },
  startingLineups: {
    ...baseSet!.startingLineups,
    home: {
      options: {
        liberoReplaceMode: 0 as const,
        liberoReplacePosition: Position.NONE as const,
      },
      starting: [],
      liberos: [],
      substitutes: substitutes.map((id) => ({ id })),
    },
  },
});

const gameWith = (...sets: ReturnType<typeof setWith>[]) =>
  createGame({ win: null, sets });

const setUp = async (ui: ReactNode, game: ReturnType<typeof gameWith>) => {
  let mutate!: ScopedMutator;
  const MutateProbe = () => {
    ({ mutate } = useSWRConfig());
    return null;
  };
  const { store, gameLoaded } = renderGame(
    <PendingWritesOwner>
      <MutateProbe />
      {ui}
    </PendingWritesOwner>,
    game,
  );
  await gameLoaded();

  return {
    user: userEvent.setup(),
    updateGame: (updated: ReturnType<typeof gameWith>) =>
      act(async () => {
        await mutate(`/api/games/${game.id}`, updated, { revalidate: false });
      }),
    removeSubstitute: (id: string) =>
      act(() => {
        store.dispatch(lineupActions.removeSubstitutePlayer(id));
      }),
    showPanel: (mode: LineupOptionMode) =>
      act(() => {
        store.dispatch(lineupActions.setOptionMode(mode));
      }),
  };
};

const substituteCount = (count: number) =>
  screen.findByRole("heading", { name: `替補名單 (${count}/6)` });

const homeServe = () => screen.getByRole("radio", { name: "我方先發球" });

const openNewSet = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(await screen.findByRole("button", { name: "新增一局" }));

describe("SetOptions dialog", () => {
  it("keeps the lineup and serve being edited when the game data changes", async () => {
    const { user, updateGame, removeSubstitute } = await setUp(
      <SetsList gameId="game-1" />,
      gameWith(setWith("p1", "p2")),
    );
    await openNewSet(user);
    await substituteCount(2);

    await user.click(homeServe());
    removeSubstitute("p1");
    await updateGame(gameWith({ ...setWith("p1", "p2"), entries: [] }));

    expect(await substituteCount(1)).toBeInTheDocument();
    expect(homeServe()).toBeChecked();
  });

  it("keeps the chosen serve while a player is being edited", async () => {
    const { user, showPanel } = await setUp(
      <SetsList gameId="game-1" />,
      gameWith(setWith("p1")),
    );
    await openNewSet(user);
    await user.click(homeServe());

    showPanel(LineupOptionMode.PLAYERINFO);
    expect(
      screen.queryByRole("radio", { name: "我方先發球" }),
    ).not.toBeInTheDocument();
    showPanel(LineupOptionMode.NONE);

    expect(homeServe()).toBeChecked();
  });

  it("loads the current lineup and serve again when reopened", async () => {
    const { user, updateGame, removeSubstitute } = await setUp(
      <SetsList gameId="game-1" />,
      gameWith(setWith("p1", "p2")),
    );
    await openNewSet(user);
    await user.click(homeServe());
    removeSubstitute("p1");

    await user.keyboard("{Escape}");
    await openNewSet(user);

    expect(await substituteCount(2)).toBeInTheDocument();
    expect(homeServe()).not.toBeChecked();

    await user.keyboard("{Escape}");
    await updateGame(gameWith(setWith("p1")));
    await openNewSet(user);

    expect(await substituteCount(1)).toBeInTheDocument();
  });

  it("loads the lineup of the set it is opened for", async () => {
    const { user } = await setUp(
      <SetsList gameId="game-1" />,
      gameWith(setWith("p1", "p2"), setWith("p1")),
    );

    await user.click(await screen.findByText("第 1 局"));
    await user.click(await screen.findByRole("button", { name: "檢視設定" }));
    expect(await substituteCount(2)).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await openNewSet(user);

    expect(await substituteCount(1)).toBeInTheDocument();
  });

  it("starts from the last set's lineup when opened between sets", async () => {
    const finishedSet = {
      ...setWith("p1", "p2"),
      entries: baseSet!.entries.map((entry) =>
        entry.type === EntryType.RALLY
          ? {
              ...entry,
              home: { ...entry.home, score: 25 },
              away: { ...entry.away, score: 20 },
            }
          : entry,
      ),
    };
    const { user } = await setUp(
      <Game gameId="game-1" setIndex={0} />,
      gameWith(finishedSet),
    );

    await user.click(await screen.findByRole("button", { name: "新的一局" }));

    expect(await substituteCount(2)).toBeInTheDocument();
  });
});
