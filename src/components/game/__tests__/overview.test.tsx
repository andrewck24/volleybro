import GameOverview from "@/components/game/overview";
import { createGame } from "@test/support/fixtures/entities";
import { renderGame } from "@test/support/react/render-game";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

it("shows both full team names when a user opens match information", async () => {
  const user = userEvent.setup();
  const game = createGame();
  const home = "Northwestern University Volleyball Club";
  const away = "國立臺北科技大學資訊工程系排球隊";
  game.teams.home.name = home;
  game.teams.away.name = away;
  renderGame(<GameOverview gameId={game.id} />, game);

  await user.click(await screen.findByRole("button", { name: "賽事資訊" }));

  const info = within(screen.getByRole("dialog", { name: "賽事資訊" }));
  expect(info.getByText(home)).toBeVisible();
  expect(info.getByText(away)).toBeVisible();
});
