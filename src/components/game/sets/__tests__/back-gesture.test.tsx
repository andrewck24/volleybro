import { pressAndroidBack } from "@test/support/dom/android-back";

import { SetsList } from "@/components/game/sets/list";
import { game, rally } from "@test/support/fixtures/editing-game";
import { exhaustPendingWriteRetries } from "@test/support/pending-writes";
import { PendingWritesOwner } from "@test/support/react/pending-writes-owner";
import { holdEditedWrite } from "@test/support/react/render-editing-game";
import { renderGame } from "@test/support/react/render-game";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

const openEditor = async () => {
  const user = userEvent.setup();
  const { gameLoaded, store } = renderGame(
    <PendingWritesOwner>
      <SetsList gameId={game.id} />
    </PendingWritesOwner>,
    {
      ...game,
      sets: [
        {
          ...game.sets[0]!,
          targetScore: 2,
          entries: [{ ...rally, home: { ...rally.home, score: 2 } }],
        },
      ],
    },
  );
  await gameLoaded();
  await user.click(await screen.findByText("第 1 局"));
  await user.click(await screen.findByRole("button", { name: "查看紀錄" }));
  const [entry] = await screen.findAllByText("發球");
  fireEvent.click(entry!);
  await screen.findByText("編輯逐球紀錄");
  return store;
};

const getRallyList = () =>
  screen.getByRole("dialog", { name: "第 1 局逐球記錄", hidden: true });

describe("SetsList with the Android back gesture", () => {
  it("leaves the editor and then closes the set's entry list", async () => {
    const store = await openEditor();

    pressAndroidBack();

    await waitFor(() =>
      expect(screen.queryByText("編輯逐球紀錄")).not.toBeInTheDocument(),
    );
    const rallyList = getRallyList();
    expect(rallyList).toBeVisible();
    expect(store.getState().game.editing.entryDraft.id).toBe("");

    pressAndroidBack();

    await waitFor(() => expect(rallyList).not.toBeInTheDocument());
  });

  it("keeps the editor and the list open while the edit is being written", async () => {
    const store = await openEditor();
    holdEditedWrite(store);

    pressAndroidBack({ canBeRefused: true });

    expect(screen.getByText("編輯逐球紀錄")).toBeInTheDocument();
    expect(getRallyList()).toBeInTheDocument();
    expect(store.getState().game.editing.entryDraft.id).toBeTruthy();
  });

  it("still leaves only the editor when the write fails after two gestures", async () => {
    const store = await openEditor();
    holdEditedWrite(store);
    pressAndroidBack({ canBeRefused: true });
    pressAndroidBack();
    act(() => exhaustPendingWriteRetries(store, rally.id));

    pressAndroidBack();

    await waitFor(() =>
      expect(screen.queryByText("編輯逐球紀錄")).not.toBeInTheDocument(),
    );
    expect(getRallyList()).toBeInTheDocument();
    expect(store.getState().game.editing.entryDraft.id).toBe("");
  });
});
