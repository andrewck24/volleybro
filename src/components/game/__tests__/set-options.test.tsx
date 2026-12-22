import Game from "@/components/game";
import { SetsList } from "@/components/game/sets/list";
import { createLineupGame } from "@test/support/fixtures/lineup-game";
import { createRecordedRally } from "@test/support/fixtures/entries";
import { server } from "@test/support/msw/server";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import { renderGame } from "@test/support/react/render-game";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { useSWRConfig, type ScopedMutator } from "swr";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

type Game = ReturnType<typeof createLineupGame>;

const game = createLineupGame();
const [firstSet] = game.sets;
const [otherSet] = createLineupGame({
  starting: { 0: { id: "s1" } },
  serve: "away",
}).sets;
const gameWith = (...sets: Game["sets"]): Game => ({ ...game, sets });

const FIRST_SET_COURT = ["10", "1", "2", "3", "4", "5", "6"];
const ROTATED_COURT = ["10", "2", "3", "4", "5", "6", "1"];
const OTHER_SET_COURT = ["10", "11", "2", "3", "4", "5", "6"];

const setUp = async (ui: ReactNode, game: Game) => {
  let mutate!: ScopedMutator;
  const MutateProbe = () => {
    ({ mutate } = useSWRConfig());
    return null;
  };
  const { gameLoaded } = renderGame(
    <PendingWritesOwner>
      <MutateProbe />
      {ui}
    </PendingWritesOwner>,
    game,
  );
  await gameLoaded();

  return {
    user: userEvent.setup(),
    updateGame: (updated: Game) =>
      act(async () => {
        await mutate(`/api/games/${game.id}`, updated, { revalidate: false });
      }),
  };
};

const dialog = () => within(screen.getByRole("dialog"));
const court = () =>
  dialog()
    .getAllByText(/^\d+$/)
    .map((number) => number.textContent);
const homeServe = () => dialog().getByRole("radio", { name: "我方先發球" });

type User = ReturnType<typeof userEvent.setup>;

const openNewSet = async (user: User) =>
  user.click(await screen.findByRole("button", { name: "新增一局" }));

const closeDialog = async (user: User) => {
  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
};

const recordNewSetRequests = () => {
  const requests: string[] = [];
  server.use(
    http.all("/api/games/game-1/sets", ({ request }) => {
      requests.push(`${request.method} ${new URL(request.url).search}`);
      return HttpResponse.json({ code: "INVALID_INPUT" }, { status: 400 });
    }),
  );
  return requests;
};

describe("SetOptions dialog", () => {
  it("keeps the lineup and serve being edited when the game data changes", async () => {
    const { user, updateGame } = await setUp(
      <SetsList gameId="game-1" />,
      gameWith(firstSet!),
    );
    await openNewSet(user);

    await user.click(dialog().getByText("輪轉"));
    await user.click(homeServe());
    await updateGame(gameWith(otherSet!));

    expect(court()).toEqual(ROTATED_COURT);
    expect(homeServe()).toBeChecked();
  });

  it("keeps the chosen serve after looking at a player's details", async () => {
    const { user } = await setUp(
      <SetsList gameId="game-1" />,
      gameWith(firstSet!),
    );
    await openNewSet(user);
    await user.click(homeServe());

    await user.click(dialog().getByText("1"));
    expect(dialog().getByText("球員資訊")).toBeInTheDocument();
    await user.click(dialog().getAllByText("1")[0]!);

    expect(homeServe()).toBeChecked();
  });

  it("loads the current lineup and serve again when reopened", async () => {
    const { user, updateGame } = await setUp(
      <SetsList gameId="game-1" />,
      gameWith(firstSet!),
    );
    await openNewSet(user);
    await user.click(dialog().getByText("輪轉"));
    await user.click(homeServe());

    await closeDialog(user);
    await openNewSet(user);

    expect(court()).toEqual(FIRST_SET_COURT);
    expect(homeServe()).not.toBeChecked();

    await closeDialog(user);
    await updateGame(gameWith(otherSet!));
    await openNewSet(user);

    expect(court()).toEqual(OTHER_SET_COURT);
    expect(homeServe()).toBeChecked();
  });

  it("loads the lineup of the set it is opened for", async () => {
    const { user } = await setUp(
      <SetsList gameId="game-1" />,
      gameWith(firstSet!, otherSet!),
    );

    await user.click(await screen.findByText("第 1 局"));
    await user.click(await screen.findByRole("button", { name: "檢視設定" }));
    expect(court()).toEqual(FIRST_SET_COURT);

    await closeDialog(user);
    await openNewSet(user);

    expect(court()).toEqual(OTHER_SET_COURT);
  });

  it("still asks for a new set when another recorder has added it meanwhile", async () => {
    const requests = recordNewSetRequests();
    const { user, updateGame } = await setUp(
      <SetsList gameId="game-1" />,
      gameWith(firstSet!),
    );
    await openNewSet(user);

    await updateGame(gameWith(firstSet!, otherSet!));
    await user.click(dialog().getByRole("button", { name: "開始新一局" }));

    await waitFor(() => expect(requests).toEqual(["POST ?si=1"]));
  });

  it("starts the set it was opened for when opened between sets", async () => {
    const requests = recordNewSetRequests();
    const finishedSet = {
      ...firstSet!,
      entries: [
        createRecordedRally({
          home: { score: 25, type: 2, num: 0 },
          away: { score: 20, type: 2, num: 0 },
        }),
      ],
    };
    const { user, updateGame } = await setUp(
      <Game gameId="game-1" setIndex={0} />,
      gameWith(finishedSet),
    );
    await user.click(await screen.findByRole("button", { name: "新的一局" }));
    expect(court()).toEqual(FIRST_SET_COURT);

    await updateGame(gameWith(finishedSet, otherSet!));
    expect(
      dialog().getByRole("heading", { name: "第 2 局設定" }),
    ).toBeInTheDocument();
    await user.click(dialog().getByRole("button", { name: "開始新一局" }));

    await waitFor(() => expect(requests).toEqual(["POST ?si=1"]));
  });
});
