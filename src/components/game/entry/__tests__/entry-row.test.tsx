import { Entry, EntryRow } from "@/components/game/entry";
import type { Rally } from "@/entities/game";
import type { GamePlayerView } from "@/lib/features/game/types";
import {
  createRecordedRally,
  toEntryView,
} from "@test/support/fixtures/entries";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToStaticMarkup } from "react-dom/server";
import { RiErrorWarningLine } from "react-icons/ri";

const players: GamePlayerView[] = [{ id: "p1", name: "選手一", number: 4 }];

const entry = toEntryView(
  createRecordedRally({
    home: { action: "serve-point", gamePlayerId: "p1" },
    away: { action: "reception-fault" },
  }),
);
const score = { home: 1, away: 0 };

describe("Entry", () => {
  it("renders nothing without throwing when entry is undefined", () => {
    const { container } = render(
      <Entry entry={undefined} score={score} players={[]} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("reserves the trailing icon slot in a plain entry", () => {
    render(<Entry entry={entry} score={score} players={players} />);

    expect(screen.getByTestId("entry-trailing-icon")).toBeEmptyDOMElement();
  });

  it("renders no control when it has no click handler", () => {
    render(<Entry entry={entry} score={score} players={players} />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it.each(["{Enter}", " "])(
    "is a Tab-reachable button that opens with %s",
    async (key) => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(
        <Entry
          entry={entry}
          score={score}
          players={players}
          onClick={onClick}
        />,
      );

      await user.tab();
      expect(screen.getByRole("button")).toHaveFocus();
      await user.keyboard(key);
      expect(onClick).toHaveBeenCalledTimes(1);
    },
  );
});

describe("EntryRow", () => {
  it("exposes stable hooks on rally score badges", () => {
    render(
      <EntryRow
        entry={entry}
        score={score}
        players={players}
        isLatest={true}
      />,
    );

    expect(
      screen.getByText("1", { selector: "[data-score-badge]" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("0", { selector: "[data-score-badge]" }),
    ).toBeInTheDocument();
  });

  it.each<[string, Rally, string, string]>([
    [
      "our rotation fault",
      { home: { action: "rotation-fault" } },
      "輪轉",
      "--",
    ],
    [
      "the opponent's rotation fault",
      { away: { action: "rotation-fault" } },
      "--",
      "輪轉",
    ],
    [
      "our own serve fault",
      { home: { action: "serve-fault", gamePlayerId: "p1" } },
      "4發球",
      "--",
    ],
    [
      "our block fault beside the opponent's attack",
      {
        home: { action: "block-fault", gamePlayerId: "p1" },
        away: { action: "attack-point" },
      },
      "4攔網",
      "攻擊",
    ],
  ])("shows %s as the two sides recorded it", (_name, rally, ours, theirs) => {
    render(
      <EntryRow
        entry={toEntryView(createRecordedRally(rally))}
        score={score}
        players={players}
        isLatest={true}
      />,
    );

    expect(screen.getByTestId("entry-row").textContent).toContain(
      `10${ours}${theirs}`,
    );
  });

  it("starts with collapsed detail state", () => {
    render(
      <EntryRow
        entry={entry}
        score={score}
        players={players}
        isLatest={true}
      />,
    );

    expect(screen.getByTestId("entry-row-expanded")).toHaveAttribute(
      "data-open",
      "false",
    );
    expect(screen.getByTestId("entry-row")).toHaveAttribute(
      "data-expanded",
      "false",
    );
  });

  it.each(["{Enter}", " "])(
    "toggles from the keyboard with %s",
    async (key) => {
      const user = userEvent.setup();
      render(
        <EntryRow
          entry={entry}
          score={score}
          players={players}
          isLatest={true}
        />,
      );

      await user.tab();
      const header = screen.getByRole("button", { expanded: false });
      expect(header).toHaveFocus();

      await user.keyboard(key);
      expect(header).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByTestId("entry-row")).toHaveAttribute(
        "data-expanded",
        "true",
      );

      await user.keyboard(key);
      expect(header).toHaveAttribute("aria-expanded", "false");
    },
  );

  it("makes the hidden actions of a collapsed row inert", async () => {
    const user = userEvent.setup();
    render(
      <EntryRow
        entry={entry}
        score={score}
        players={players}
        isLatest={true}
      />,
    );
    const panel = screen.getByTestId("entry-row-expanded");

    expect(panel).toHaveAttribute("inert");
    await user.click(screen.getByRole("button", { expanded: false }));
    expect(panel).not.toHaveAttribute("inert");
  });

  it("reaches the actions from the keyboard without toggling the row", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(
      <EntryRow
        entry={entry}
        score={score}
        players={players}
        isLatest={true}
        onEdit={onEdit}
      />,
    );

    await user.tab();
    await user.keyboard("{Enter}");
    await user.tab();
    expect(screen.getByTestId("entry-action-edit")).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("entry-row")).toHaveAttribute(
      "data-expanded",
      "true",
    );
  });

  it("renders no control when it is not interactive", () => {
    render(
      <EntryRow
        entry={entry}
        score={score}
        players={players}
        isLatest={true}
        interactive={false}
      />,
    );

    expect(
      screen.queryByRole("button", { expanded: false }),
    ).not.toBeInTheDocument();
  });

  it("toggles the inline-expanded accordion content on tap", async () => {
    const user = userEvent.setup();
    render(
      <EntryRow
        entry={entry}
        score={score}
        players={players}
        isLatest={true}
      />,
    );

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
    render(
      <EntryRow
        entry={entry}
        score={score}
        players={players}
        onEdit={vi.fn()}
        isLatest={true}
      />,
    );

    await user.click(screen.getByTestId("entry-row"));
    expect(screen.getByTestId("entry-action-edit")).toBeInTheDocument();
    expect(screen.queryByTestId("entry-action-delete")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("entry-action-rollbackToHere"),
    ).not.toBeInTheDocument();
  });

  it("shows only edit for a non-latest entry; delete/rollback are hidden", async () => {
    const user = userEvent.setup();
    render(
      <EntryRow
        entry={entry}
        score={score}
        players={players}
        onEdit={vi.fn()}
        isLatest={false}
      />,
    );

    await user.click(screen.getByTestId("entry-row"));
    expect(screen.getByTestId("entry-action-edit")).toBeInTheDocument();
    expect(screen.queryByTestId("entry-action-delete")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("entry-action-rollbackToHere"),
    ).not.toBeInTheDocument();
  });

  it("shows no failed-write mark or control when the write has not failed", () => {
    render(
      <EntryRow
        entry={entry}
        score={score}
        players={players}
        isLatest={true}
      />,
    );

    expect(
      screen.queryByRole("img", { name: "送出失敗" }),
    ).not.toBeInTheDocument();
    for (const name of ["重試", "捨棄", "修正"])
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  });

  it("marks a failed entry with the line warning icon", () => {
    render(
      <EntryRow
        entry={entry}
        score={score}
        players={players}
        isLatest={true}
        failedAction="retry"
      />,
    );

    const lineErrorPath = renderToStaticMarkup(<RiErrorWarningLine />).match(
      /<path .+?<\/path>/,
    )![0];
    expect(screen.getByRole("img", { name: "送出失敗" })).toContainHTML(
      lineErrorPath,
    );
  });

  it.each([
    ["retry", "重試", "onRetry"],
    ["discard", "捨棄", "onDiscard"],
    ["fix", "修正", "onEdit"],
  ] as const)(
    "marks a failed row and offers the %s control in the row actions, invoking its callback without collapsing the row",
    async (failedAction, label, callback) => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(
        <EntryRow
          entry={entry}
          score={score}
          players={players}
          isLatest={true}
          failedAction={failedAction}
          {...{ [callback]: onClick }}
        />,
      );

      const slot = screen.getByTestId("entry-trailing-icon");
      expect(within(slot).getByRole("img")).toHaveAccessibleName("送出失敗");

      await user.click(screen.getByTestId("entry-row"));
      const actions = screen.getByTestId("entry-row-expanded");
      await user.click(within(actions).getByRole("button", { name: label }));
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(actions).toHaveAttribute("data-open", "true");
    },
  );

  it("invokes the edit callback and does not also toggle expansion", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(
      <EntryRow
        entry={entry}
        score={score}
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
