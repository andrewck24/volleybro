import type { RallySides } from "@/entities/game";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { answerEntries } from "../msw/entries";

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
