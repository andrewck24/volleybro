import Game from "@/components/game";
import GameOverview from "@/components/game/overview";
import { Toaster } from "@/components/ui/toaster";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import type { ScoredGame } from "../fixtures/scored-game";
import { PendingWritesOwner } from "./pending-writes-owner";
import { renderGame } from "./render-game";

type Options = Parameters<typeof renderGame>[2];

const openWhenReady = async (
  ui: ReactNode,
  game: ScoredGame,
  isReady: () => Promise<unknown>,
  options?: Options,
) => {
  const view = renderGame(
    <PendingWritesOwner>
      {ui}
      <Toaster />
    </PendingWritesOwner>,
    game as never,
    options,
  );
  await view.gameLoaded();
  await isReady();
  await waitFor(() =>
    expect(document.body).not.toHaveStyle({ pointerEvents: "none" }),
  );
  return { ...view, user: userEvent.setup() };
};

export const openRecordingPage = (
  game: ScoredGame,
  setIndex = 0,
  options?: Options,
) =>
  openWhenReady(
    <Game gameId="game-1" setIndex={setIndex} />,
    game,
    () => screen.findByText("比賽設定"),
    options,
  );

export const querySettingsSheet = () =>
  screen.queryByRole("dialog", { name: "比賽設定", hidden: true });

export const openOverviewPage = (game: ScoredGame) =>
  openWhenReady(<GameOverview gameId="game-1" />, game, () =>
    screen.findByRole("button", { name: /^新增一局/ }),
  );
