import { useEditingGuard } from "@/hooks/use-editing-guard";
import { gameActions } from "@/lib/features/game/game-slice";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import { makeStore, type AppStore } from "@/lib/redux/store";
import { Toaster } from "@/components/ui/toaster";
import { useToast } from "@/components/ui/use-toast";
import { exhaustPendingWriteRetries } from "@test/support/pending-writes";
import { act, renderHook, screen } from "@testing-library/react";
import { Provider } from "react-redux";

let store: AppStore;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <Provider store={store}>
    {children}
    <Toaster />
  </Provider>
);

const enterEditing = (entryId: string) => {
  store.dispatch(
    gameActions.setEditingEntryStatus({
      game: {
        info: { scoring: { setCount: 3, decidingSetPoints: 15 } },
        sets: [
          {
            options: { serve: "home" },
            entries: [
              {
                id: entryId,
                seq: 0,
                type: "Rally",
                win: true,
                home: { score: 1, type: 2, num: 0, player: { id: "p1" } },
                away: { score: 0 },
              },
            ],
          },
        ],
      } as never,
      entryIndex: 0,
    }),
  );
};

beforeEach(() => {
  store = makeStore();
});

afterEach(() => {
  const { result } = renderHook(() => useToast());
  act(() => result.current.dismiss());
});

describe("useEditingGuard", () => {
  it("is inert outside editing mode", () => {
    const { result } = renderHook(() => useEditingGuard(), { wrapper });

    expect(result.current.writing).toBe(false);

    const event = { preventDefault: jest.fn() };
    act(() => result.current.guardDismiss(event));
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("blocks dismissal while the edit's write is scheduled", () => {
    act(() => enterEditing("e1"));
    act(() => store.dispatch(gameActions.editWriteStaged("e1")));
    act(() =>
      store.dispatch(
        pendingWritesActions.enqueued({
          entry: { id: "e1", seq: 0 } as never,
          gameId: "game-1",
          setIndex: 0,
        }),
      ),
    );

    const { result } = renderHook(() => useEditingGuard(), { wrapper });
    expect(result.current.writing).toBe(true);

    const event = { preventDefault: jest.fn() };
    act(() => result.current.guardDismiss(event));
    expect(event.preventDefault).toHaveBeenCalledTimes(1);

    act(() => result.current.leaveEditing());
    expect(store.getState().game.editing.entryDraft.id).toBeTruthy();
    expect(screen.queryByText("編輯未儲存")).not.toBeInTheDocument();
  });

  it("allows dismissal after retries are exhausted and tells the recorder on leave", () => {
    act(() => enterEditing("e1"));
    act(() => store.dispatch(gameActions.editWriteStaged("e1")));
    act(() =>
      store.dispatch(
        pendingWritesActions.enqueued({
          entry: { id: "e1", seq: 0 } as never,
          gameId: "game-1",
          setIndex: 0,
        }),
      ),
    );
    act(() => exhaustPendingWriteRetries(store.dispatch, "e1"));

    const { result } = renderHook(() => useEditingGuard(), { wrapper });

    const event = { preventDefault: jest.fn() };
    act(() => result.current.guardDismiss(event));
    expect(event.preventDefault).not.toHaveBeenCalled();

    act(() => result.current.leaveEditing());
    expect(store.getState().game.editing.entryDraft.id).toBe("");
    expect(store.getState().game.editing.editWriteKey).toBeNull();
    expect(store.getState().pendingWrites.pending).toHaveLength(1);
    expect(screen.getByText("編輯未儲存")).toBeInTheDocument();
  });

  it("leaves silently once idle (no failed write)", () => {
    act(() => enterEditing("e1"));

    const { result } = renderHook(() => useEditingGuard(), { wrapper });
    act(() => result.current.leaveEditing());

    expect(store.getState().game.editing.entryDraft.id).toBe("");
    expect(screen.queryByText("編輯未儲存")).not.toBeInTheDocument();
  });
});
