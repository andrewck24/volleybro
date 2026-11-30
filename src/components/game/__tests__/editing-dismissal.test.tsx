import { EntriesEditDialog } from "@/components/game/options/edit/dialog";
import {
  holdEditedWrite,
  renderEditingGame,
} from "@test/support/react/render-editing-game";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("EntriesEditDialog", () => {
  it("cannot be dismissed by escape or an outside click while the edit is being written", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const { store } = renderEditingGame(<EntriesEditDialog gameId="game-1" />);
    holdEditedWrite(store);
    await screen.findByRole("dialog");

    await user.keyboard("{Escape}");
    await user.click(document.body);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(store.getState().game.editing.entryDraft.id).toBeTruthy();
  });

  it("closes the dialog and clears the edit draft on escape", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const { store } = renderEditingGame(<EntriesEditDialog gameId="game-1" />);
    await screen.findByRole("dialog");

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(store.getState().game.editing.entryDraft.id).toBe(""),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });
});
