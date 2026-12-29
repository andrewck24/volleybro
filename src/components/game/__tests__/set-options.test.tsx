import Game from "@/components/game";
import GameOverview from "@/components/game/overview";
import { Position } from "@/entities/team";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import { createLineupGame } from "@test/support/fixtures/lineup-game";
import { createRecordedRally } from "@test/support/fixtures/entries";
import {
  createScoredGame,
  createScoredSet,
  rally,
} from "@test/support/fixtures/scored-game";
import { deferred } from "@test/support/gates";
import { answerEntries } from "@test/support/msw/entries";
import { server } from "@test/support/msw/server";
import { openOverviewPage } from "@test/support/react/open-game-page";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import { renderGame } from "@test/support/react/render-game";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { useSWRConfig, type ScopedMutator } from "swr";

vi.mock("next/navigation", () => ({
  usePathname: () => "/game/game-1",
  useRouter: () => ({ push: vi.fn() }),
}));

type Game = ReturnType<typeof createLineupGame>;

const game = createLineupGame();
const [firstSet] = game.sets;
const [otherSet] = createLineupGame({
  starting: { 0: { gamePlayerId: "s1" } },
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

const dialog = () => within(screen.getAllByRole("dialog").at(-1)!);
const court = () =>
  dialog()
    .getAllByText(/^\d+$/)
    .map((number) => number.textContent);
const homeServe = () => dialog().getByRole("radio", { name: "我方先發球" });

type User = ReturnType<typeof userEvent.setup>;

const openNewSet = async (user: User) => {
  await user.click(await screen.findByRole("button", { name: "新增一局" }));
  const asked = screen.queryByRole("alertdialog");
  if (asked)
    await user.click(
      within(asked).getByRole("button", { name: /^新增第 \d+ 局$/ }),
    );
};

const openFirstSet = async (user: User) => {
  await user.click(
    screen.getByRole("button", { name: /^第 1 局 (獲勝|落敗|已結束|進行中)/ }),
  );
  await user.click(await screen.findByRole("tab", { name: "本局設定" }));
  await user.click(
    await screen.findByRole("button", { name: /^先發陣容與發球權/ }),
  );
};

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
      <GameOverview gameId="game-1" />,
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
      <GameOverview gameId="game-1" />,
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
      <GameOverview gameId="game-1" />,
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

  it("starts the first set after filling the removed starter's libero replacement position", async () => {
    const original = firstSet!.startingLineups.home;
    const lineup = {
      ...original,
      starting: original.starting.with(2, {
        gamePlayerId: null,
        position: Position.OP,
      }),
      liberos: [
        ...original.liberos,
        { gamePlayerId: "s2", position: Position.L },
      ],
      substitutes: [{ gamePlayerId: "s1" }],
      options: {
        liberoReplaceMode: 1 as const,
        liberoReplacePosition: Position.OP as const,
      },
    };
    const fromNewMatch = {
      ...game,
      teams: { ...game.teams, home: { ...game.teams.home, lineup } },
      sets: [],
    };
    let submitted: unknown;
    server.use(
      http.post("/api/games/game-1/sets", async ({ request }) => {
        submitted = await request.json();
        return HttpResponse.json(fromNewMatch);
      }),
    );

    const { user } = await setUp(
      <GameOverview gameId="game-1" />,
      fromNewMatch,
    );
    await openNewSet(user);
    expect(dialog().getByRole("button", { name: "開始新一局" })).toBeDisabled();

    await user.click(
      dialog().getByText((_text, card) => card?.textContent === "", {
        selector: "[data-player-card]",
      }),
    );
    await user.click(dialog().getByText("s1"));
    await user.click(dialog().getByRole("button", { name: "返回設定" }));
    const start = dialog().getByRole("button", { name: "開始新一局" });
    expect(start).toBeEnabled();
    await user.click(start);

    await waitFor(() =>
      expect(submitted).toMatchObject({
        lineup: {
          starting: expect.arrayContaining([
            { gamePlayerId: "s1", position: Position.OP },
          ]),
          options: { liberoReplaceMode: 1, liberoReplacePosition: Position.OP },
        },
      }),
    );
  });

  it("loads the lineup of the set it is opened for", async () => {
    const { user } = await setUp(
      <GameOverview gameId="game-1" />,
      gameWith(
        { ...firstSet!, result: { winner: "home", endedBy: "set" } },
        otherSet!,
      ),
    );

    await user.click(
      await screen.findByRole("button", {
        name: /^第 1 局 (獲勝|落敗|已結束|進行中)/,
      }),
    );
    await user.click(await screen.findByRole("tab", { name: "本局設定" }));
    await user.click(
      await screen.findByRole("button", { name: /^先發陣容與發球權/ }),
    );
    expect(court()).toEqual(FIRST_SET_COURT);

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "第 1 局設定" }),
      ).not.toBeInTheDocument(),
    );
    await closeDialog(user);
    await openNewSet(user);

    expect(court()).toEqual(OTHER_SET_COURT);
  });

  it("keeps the lineup editor open and retains the serve choice when its save fails", async () => {
    const request = deferred();
    server.use(
      http.put("/api/games/game-1/sets", async () => {
        await request.promise;
        return HttpResponse.error();
      }),
    );
    const { user } = await openOverviewPage(
      createScoredGame(createScoredSet(25, 20, { win: true })),
    );
    await openFirstSet(user);
    const courtEditor = within(
      screen.getByRole("dialog", { name: "第 1 局設定" }),
    );
    const awayServe = courtEditor.getByRole("radio", { name: "對方先發球" });
    await user.click(awayServe);
    const save = courtEditor.getByRole("button", { name: "儲存設定" });
    const close = courtEditor.getByRole("button", { name: "關閉" });
    await user.click(save);
    try {
      expect(close).toBeDisabled();
      await user.keyboard("{Escape}");
      expect(awayServe).toBeVisible();
    } finally {
      request.release();
    }
    await waitFor(() => expect(close).toBeEnabled());
    expect(awayServe).toBeChecked();
  });

  it("still asks for a new set when another recorder has added it meanwhile", async () => {
    const requests = recordNewSetRequests();
    const { user, updateGame } = await setUp(
      <GameOverview gameId="game-1" />,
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

  const scoredSet = {
    ...createScoredSet(13, 9),
    result: { winner: "home", endedBy: "set" },
  } as const;
  const newRally = rally(14, 9, "e2", 1);
  const editedRally = {
    ...rally(14, 9),
    editedAt: "2026-12-23T00:00:00.000Z",
  };

  it.each([
    {
      written: "a rally",
      action: "a set was being saved",
      entry: newRally,
      isEdit: false,
      open: openFirstSet,
      submit: "儲存設定",
      answer: createScoredGame(scoredSet),
    },
    {
      written: "an edit",
      action: "a set was being saved",
      entry: editedRally,
      isEdit: true,
      open: openFirstSet,
      submit: "儲存設定",
      answer: createScoredGame(scoredSet),
    },
    {
      written: "a rally",
      action: "a new set was starting",
      entry: newRally,
      isEdit: false,
      open: openNewSet,
      submit: "開始新一局",
      answer: createScoredGame(scoredSet, {
        ...createScoredSet(0, 0),
        entries: [],
      }),
    },
  ])(
    "keeps $written written while $action",
    async ({ entry, isEdit, open, submit, answer }) => {
      const answered = deferred();
      server.use(
        http.all("/api/games/game-1/sets", async () => {
          await answered.promise;
          return HttpResponse.json(answer);
        }),
      );
      answerEntries(() => HttpResponse.json({ entries: [entry] }));
      const { user, store } = await openOverviewPage(
        createScoredGame(scoredSet),
      );
      const firstSetRow = () =>
        screen.getByRole("button", {
          name: /^第 1 局 (獲勝|落敗|已結束|進行中)/,
          hidden: true,
        });
      await open(user);
      const submitButton = screen.getByRole("button", { name: submit });
      await user.click(submitButton);
      expect(submitButton).toBeDisabled();

      act(() => {
        store.dispatch(
          pendingWritesActions.enqueued({
            gameId: "game-1",
            setIndex: 0,
            entry: { ...entry, at: "2026-12-23T00:00:00.000Z" },
            isEdit,
          } as never),
        );
      });
      await waitFor(() =>
        expect(store.getState().pendingWrites.pending).toHaveLength(0),
      );
      expect(firstSetRow()).toHaveAccessibleName(/14：9/);
      answered.release();

      await waitFor(() => expect(submitButton).toBeEnabled());
      expect(firstSetRow()).toHaveAccessibleName(/14：9/);
    },
  );
});
