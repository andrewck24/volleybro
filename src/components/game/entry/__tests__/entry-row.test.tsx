import { Entry, EntryRow } from "@/components/game/entry";
import { EntryType, MoveType } from "@/entities/game";
import type { EntryView, GamePlayerView } from "@/lib/features/game/types";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const players: GamePlayerView[] = [{ id: "p1", name: "選手一", number: 4 }];

const entry: EntryView = {
  type: EntryType.RALLY,
  win: true,
  home: {
    score: 1,
    type: MoveType.SERVING,
    num: 0,
    player: { id: "p1", zone: 1 },
  },
  away: { score: 0, type: MoveType.SERVING, num: 1 },
} as unknown as EntryView;

describe("Entry", () => {
  it("renders nothing without throwing when entry is undefined", () => {
    const { container } = render(<Entry entry={undefined} players={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("reserves the trailing icon slot in a plain entry", () => {
    render(<Entry entry={entry} players={players} />);

    expect(screen.getByTestId("entry-trailing-icon")).toBeEmptyDOMElement();
  });
});

describe("EntryRow", () => {
  it("exposes stable hooks on rally score badges", () => {
    render(<EntryRow entry={entry} players={players} isLatest={true} />);

    expect(
      screen.getByText("1", { selector: "[data-score-badge]" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("0", { selector: "[data-score-badge]" }),
    ).toBeInTheDocument();
  });

  it("starts with collapsed detail state", () => {
    render(<EntryRow entry={entry} players={players} isLatest={true} />);

    expect(screen.getByTestId("entry-row-expanded")).toHaveAttribute(
      "data-open",
      "false",
    );
    expect(screen.getByTestId("entry-row")).toHaveAttribute(
      "data-expanded",
      "false",
    );
  });

  it("toggles the inline-expanded accordion content on tap", async () => {
    const user = userEvent.setup();
    render(<EntryRow entry={entry} players={players} isLatest={true} />);

    await user.click(screen.getByTestId("entry-row"));
    expect(screen.getByTestId("entry-row-expanded")).toHaveAttribute(
      "data-open",
      "true",
    );
    expect(screen.getByTestId("entry-row")).toHaveAttribute(
      "data-expanded",
      "true",
    );

    await user.click(screen.getByTestId("entry-row"));
    expect(screen.getByTestId("entry-row-expanded")).toHaveAttribute(
      "data-open",
      "false",
    );
  });

  it("keeps delete and rollback hidden until their reducers exist", async () => {
    const user = userEvent.setup();
    render(<EntryRow entry={entry} players={players} isLatest={true} />);

    await user.click(screen.getByTestId("entry-row"));
    expect(screen.getByTestId("entry-action-edit")).toBeInTheDocument();
    expect(screen.queryByTestId("entry-action-delete")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("entry-action-rollbackToHere"),
    ).not.toBeInTheDocument();
  });

  it("shows only edit for a non-latest entry; delete/rollback are hidden", async () => {
    const user = userEvent.setup();
    render(<EntryRow entry={entry} players={players} isLatest={false} />);

    await user.click(screen.getByTestId("entry-row"));
    expect(screen.getByTestId("entry-action-edit")).toBeInTheDocument();
    expect(screen.queryByTestId("entry-action-delete")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("entry-action-rollbackToHere"),
    ).not.toBeInTheDocument();
  });

  it("shows no failed-write mark or control when the write has not failed", () => {
    render(<EntryRow entry={entry} players={players} isLatest={true} />);

    expect(
      screen.queryByRole("img", { name: "送出失敗" }),
    ).not.toBeInTheDocument();
    for (const name of ["重試", "捨棄", "修正"])
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  });

  it.each([
    ["retry", "重試", "onRetry"],
    ["discard", "捨棄", "onDiscard"],
    ["fix", "修正", "onEdit"],
  ] as const)(
    "marks a failed row and offers the %s control in the row actions, invoking its callback without collapsing the row",
    async (failedAction, label, callback) => {
      const user = userEvent.setup();
      const onClick = jest.fn();
      render(
        <EntryRow
          entry={entry}
          players={players}
          isLatest={true}
          failedAction={failedAction}
          {...{ [callback]: onClick }}
        />,
      );

      const slot = screen.getByTestId("entry-trailing-icon");
      expect(within(slot).getByRole("img", { name: "送出失敗" })).toBe(
        within(slot).getByRole("img"),
      );

      await user.click(screen.getByTestId("entry-row"));
      const actions = screen.getByTestId("entry-row-expanded");
      await user.click(within(actions).getByRole("button", { name: label }));
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(actions).toHaveAttribute("data-open", "true");
    },
  );

  it("invokes the edit callback and does not also toggle expansion", async () => {
    const user = userEvent.setup();
    const onEdit = jest.fn();
    render(
      <EntryRow
        entry={entry}
        players={players}
        isLatest={true}
        onEdit={onEdit}
      />,
    );

    await user.click(screen.getByTestId("entry-row"));
    await user.click(screen.getByTestId("entry-action-edit"));

    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});
