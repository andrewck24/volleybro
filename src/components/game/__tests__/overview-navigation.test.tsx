import Game from "@/components/game";
import {
  createScoredGame,
  createScoredSet,
} from "@test/support/fixtures/scored-game";
import {
  openOverviewPage,
  openRecordingPage,
} from "@test/support/react/open-game-page";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import { renderGame } from "@test/support/react/render-game";
import { fireEvent, screen, waitFor } from "@testing-library/react";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/game/game-1",
  useRouter: () => ({ push }),
}));

beforeEach(() => push.mockClear());

it.each(["recording", "between sets"])(
  "opens the match overview from %s",
  async (screenName) => {
    const set = createScoredSet(10, 5);
    const game = createScoredGame(
      screenName === "recording"
        ? set
        : { ...set, result: { winner: "home", endedBy: "set" } },
    );
    const { user } = await openRecordingPage(game);
    await user.click(screen.getByRole("button", { name: "比賽總覽" }));
    expect(push).toHaveBeenCalledWith("/game/game-1");
  },
);

it("opens the match overview while the recording page is loading", async () => {
  renderGame(
    <PendingWritesOwner>
      <Game gameId="game-1" setIndex={0} />
    </PendingWritesOwner>,
    createScoredGame(createScoredSet(0, 0)) as never,
  );
  fireEvent.click(screen.getByRole("button", { name: "比賽總覽" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/game/game-1"));
});

const reloadOnGuardEntry = () =>
  window.history.pushState({ __volleyBackGuard: true }, "");

it.each([
  ["recording page", openRecordingPage],
  ["overview", openOverviewPage],
])(
  "removes an entry left by a reload once the %s has loaded",
  async (_, open) => {
    reloadOnGuardEntry();

    await open(createScoredGame(createScoredSet(25, 5, { win: true })));

    await waitFor(() =>
      expect(window.history.state?.__volleyBackGuard).not.toBe(true),
    );
  },
);

it("keeps that entry for the guard of an unsaved result", async () => {
  reloadOnGuardEntry();
  const back = vi.spyOn(window.history, "back");
  const length = window.history.length;

  await openRecordingPage(createScoredGame(createScoredSet(25, 5)));
  await screen.findByRole("alertdialog");

  expect(back).not.toHaveBeenCalled();
  expect(window.history.length).toBe(length);
  window.history.replaceState(null, "");
});
