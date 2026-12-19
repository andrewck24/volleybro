import { SetOptions } from "@/components/game/set-options";
import { Dialog } from "@/components/ui/dialog";
import { Position } from "@/entities/team";
import { lineupActions } from "@/lib/features/team/lineup-slice";
import { makeStore } from "@/lib/redux/store";
import { deferred } from "@test/support/gates";
import { createGame } from "@test/support/fixtures/entities";
import { server } from "@test/support/msw/server";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { act, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { Provider } from "react-redux";
import { useSWRConfig, type ScopedMutator } from "swr";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

const players = [
  { id: "p1", name: "Amy", number: 1 },
  { id: "p2", name: "Bea", number: 2 },
];

const lineupWith = (...substitutes: string[]) => ({
  options: {
    liberoReplaceMode: 0 as const,
    liberoReplacePosition: Position.NONE as const,
  },
  starting: [],
  liberos: [],
  substitutes: substitutes.map((id) => ({ id })),
});

const baseGame = createGame();

const setWith = (...substitutes: string[]) => ({
  ...baseGame.sets[0]!,
  startingLineups: {
    ...baseGame.sets[0]!.startingLineups,
    home: lineupWith(...substitutes),
  },
});

const gameWith = (...sets: ReturnType<typeof setWith>[]) =>
  createGame({
    id: "rec-1",
    teams: {
      ...baseGame.teams,
      home: { ...baseGame.teams.home, players },
    },
    sets,
  });

const serve = (game: ReturnType<typeof gameWith>) =>
  server.use(http.get("/api/games/rec-1", () => HttpResponse.json(game)));

const setUp = () => {
  const store = makeStore();
  let mutate!: ScopedMutator;
  const Probe = () => {
    ({ mutate } = useSWRConfig());
    return null;
  };
  const cache = new Map();
  const view = (open: boolean, setIndex: number) => (
    <Provider store={store}>
      <SwrIsolation cache={cache}>
        <Probe />
        <Dialog open={open}>
          <SetOptions gameId="rec-1" setIndex={setIndex} isNewSet={false} />
        </Dialog>
      </SwrIsolation>
    </Provider>
  );
  const { rerender } = render(view(true, 0));

  return {
    show: (open: boolean, setIndex = 0) => rerender(view(open, setIndex)),
    updateGame: (game: ReturnType<typeof gameWith>) =>
      act(async () => {
        await mutate("/api/games/rec-1", game, { revalidate: false });
      }),
    removeSubstitute: (id: string) =>
      act(() => {
        store.dispatch(lineupActions.removeSubstitutePlayer(id));
      }),
  };
};

const substituteCount = (count: number) =>
  screen.findByRole("heading", { name: `替補名單 (${count}/6)` });

describe("SetOptions dialog lineup", () => {
  it("keeps the edits when the game data changes while the dialog is open", async () => {
    serve(gameWith(setWith("p1", "p2")));
    const { updateGame, removeSubstitute } = setUp();
    await substituteCount(2);

    removeSubstitute("p1");
    await updateGame(gameWith(setWith("p1", "p2"), setWith("p1")));

    expect(await substituteCount(1)).toBeInTheDocument();
  });

  it("loads the current lineup again when the dialog is reopened", async () => {
    serve(gameWith(setWith("p1", "p2")));
    const { show, updateGame, removeSubstitute } = setUp();
    await substituteCount(2);
    removeSubstitute("p1");

    show(false);
    show(true);

    expect(await substituteCount(2)).toBeInTheDocument();

    show(false);
    await updateGame(gameWith(setWith("p1")));
    show(true);

    expect(await substituteCount(1)).toBeInTheDocument();
  });

  it("loads the lineup of the set it changes to", async () => {
    serve(gameWith(setWith("p1", "p2"), setWith("p1")));
    const { show } = setUp();
    await substituteCount(2);

    show(true, 1);

    expect(await substituteCount(1)).toBeInTheDocument();
  });

  it("loads the lineup once the game arrives after the dialog opens", async () => {
    const { promise, release } = deferred();
    server.use(
      http.get("/api/games/rec-1", async () => {
        await promise;
        return HttpResponse.json(gameWith(setWith("p1", "p2")));
      }),
    );
    setUp();
    expect(
      screen.queryByRole("heading", { name: /替補名單 \(\d/ }),
    ).not.toBeInTheDocument();

    release();

    expect(await substituteCount(2)).toBeInTheDocument();
  });
});
