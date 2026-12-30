import Game from "@/components/game";
import { afterBackConfirmation } from "@/hooks/use-back-confirmation";
import {
  createScoredGame,
  createScoredSet,
} from "@test/support/fixtures/scored-game";
import { openRecordingPage } from "@test/support/react/open-game-page";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import { renderGame } from "@test/support/react/render-game";
import { fireEvent, screen, waitFor } from "@testing-library/react";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(async () => {
  await new Promise<void>((resolve) => afterBackConfirmation(resolve));
  push.mockClear();
});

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
