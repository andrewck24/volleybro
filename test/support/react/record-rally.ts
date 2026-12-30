import type { Game } from "@/entities/game";
import type { RallySides } from "@/entities/game";
import { Position } from "@/entities/player";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createGame } from "../fixtures/entities";
import type { answerEntries } from "../msw/entries";

const PLAYERS = [
  { id: "p1", number: 11, name: "王小明" },
  { id: "p2", number: 12, name: "陳大文" },
  { id: "p3", number: 13 },
  { id: "p4", number: 14, name: "林小華" },
  { id: "p5", number: 15, name: "張小強" },
  { id: "p6", number: 16, name: "李小龍" },
];
export const BACK = 11;
export const FRONT = 13;

const base = createGame();
const [firstSet] = base.sets;

export const gameOf = (entries: Game["sets"][number]["entries"] = []) =>
  createGame({
    result: null,
    teams: {
      ...base.teams,
      home: { ...base.teams.home, players: PLAYERS },
    },
    sets: [
      {
        ...firstSet!,
        result: null,
        options: { ...firstSet!.options, serve: "home" },
        startingLineups: {
          home: {
            ...firstSet!.startingLineups.home,
            starting: PLAYERS.map(({ id }) => ({
              gamePlayerId: id,
              position: Position.OH,
            })),
            liberos: [],
          },
        },
        entries,
      },
    ],
  });

export const tapPlayer = async (number: number, container?: HTMLElement) =>
  userEvent.click(
    await (container ? within(container) : screen).findByText(String(number), {
      selector: "[data-player-card] p",
    }),
  );

export const button = (name: string | RegExp) =>
  screen.getByRole("button", { name });
export const tap = (name: string | RegExp) => userEvent.click(button(name));
export const move = (outcome: "win" | "loss", action: string) =>
  userEvent.click(
    screen
      .getAllByRole("button", { name: action })
      .find((b) => b.getAttribute("data-move-outcome") === outcome)!,
  );
export const textOf = (element: HTMLElement) =>
  element.getAttribute("aria-label") ?? element.textContent;
export const chosen = () =>
  screen.queryAllByRole("button", { pressed: true }).map(textOf);

export const send = async (puts: ReturnType<typeof answerEntries>) => {
  await userEvent.click(screen.getByRole("img", { name: "送出" }));
  await waitFor(() => expect(puts).toHaveLength(1));
  const [entry] = puts[0]!.body as RallySides[];
  return {
    ...(entry!.home && { home: entry!.home }),
    ...(entry!.away && { away: entry!.away }),
  };
};

export const by = (action: string, gamePlayerId = "p1") => ({
  action,
  gamePlayerId,
});

export const ourPoint = (
  action: string,
  gamePlayerId: string,
  fault?: string,
) => ({
  home: by(action, gamePlayerId),
  ...(fault && { away: { action: fault } }),
});
