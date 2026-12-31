import { act, renderHook, waitFor } from "@testing-library/react";
import { useBackConfirmation } from "@/hooks/use-back-confirmation";

const back = () => {
  window.dispatchEvent(new PopStateEvent("popstate"));
};

describe("useBackConfirmation", () => {
  beforeEach(() =>
    waitFor(() =>
      expect(window.history.state?.__volleyBackGuard).not.toBe(true),
    ),
  );

  it("asks instead of leaving, and keeps the trap armed for a second press", () => {
    const onLeave = vi.fn();
    const { result } = renderHook(() => useBackConfirmation(true, onLeave));

    act(back);
    expect(result.current.confirming).toBe(true);
    expect(onLeave).not.toHaveBeenCalled();

    act(() => result.current.cancelLeave());
    expect(result.current.confirming).toBe(false);

    act(back);
    expect(result.current.confirming).toBe(true);
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("leaves once confirmed, and stops trapping", () => {
    const onLeave = vi.fn();
    const { result } = renderHook(() => useBackConfirmation(true, onLeave));

    act(back);
    act(() => result.current.confirmLeave());

    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(result.current.confirming).toBe(false);

    act(back);
    expect(result.current.confirming).toBe(false);
  });

  it("does not trap while inactive", () => {
    const onLeave = vi.fn();
    const { result } = renderHook(() => useBackConfirmation(false, onLeave));

    act(back);

    expect(result.current.confirming).toBe(false);
    expect(onLeave).not.toHaveBeenCalled();
  });
});

const isOnGuardEntry = () => window.history.state?.__volleyBackGuard === true;

const guardEntryGone = () =>
  waitFor(() => expect(isOnGuardEntry()).toBe(false));

const nextPop = () =>
  new Promise<void>((resolve) =>
    window.addEventListener("popstate", () => resolve(), { once: true }),
  );

const goBack = async () => {
  const popped = nextPop();
  await act(async () => {
    window.history.back();
    await popped;
  });
};

describe("the guard entry", () => {
  const renderGuard = (active: boolean) =>
    renderHook(({ active }) => useBackConfirmation(active, () => {}), {
      initialProps: { active },
    });

  beforeEach(async () => {
    await guardEntryGone();
    window.history.pushState(null, "", "/before");
    window.history.pushState(null, "", "/guarded");
  });

  it("is gone after the guard turned on and off twice, so one Back leaves", async () => {
    const { rerender } = renderGuard(false);
    for (let round = 0; round < 2; round++) {
      rerender({ active: true });
      rerender({ active: false });
      await guardEntryGone();
    }

    await goBack();

    expect(window.location.pathname).toBe("/before");
  });

  it("guards again when turned on before its removal has finished", async () => {
    const { result, rerender } = renderGuard(true);
    const removed = nextPop();
    rerender({ active: false });
    rerender({ active: true });
    await act(() => removed);
    expect(isOnGuardEntry()).toBe(true);

    await goBack();

    expect(result.current.confirming).toBe(true);
    expect(window.location.pathname).toBe("/guarded");
  });

  it("is kept, not doubled, when the page was reloaded on it", async () => {
    window.history.pushState({ __volleyBackGuard: true }, "");
    const length = window.history.length;

    const { unmount } = renderGuard(true);
    expect(window.history.length).toBe(length);

    unmount();
    await guardEntryGone();
    await goBack();
    expect(window.location.pathname).toBe("/before");
  });

  it("asks again at the next Back after the recorder stays", async () => {
    const { result } = renderGuard(true);
    await goBack();
    act(() => result.current.cancelLeave());

    await goBack();

    expect(result.current.confirming).toBe(true);
    expect(window.location.pathname).toBe("/guarded");
  });

  it("leaves nothing when turned on and off again before its removal has finished", async () => {
    const { rerender } = renderGuard(true);
    const removed = nextPop();
    rerender({ active: false });
    rerender({ active: true });
    rerender({ active: false });
    await act(() => removed);
    await guardEntryGone();

    await goBack();

    expect(window.location.pathname).toBe("/before");
  });

  it("does not undo a navigation that already left it", () => {
    const { unmount } = renderGuard(true);
    window.history.pushState(null, "", "/next");
    const back = vi.spyOn(window.history, "back");

    unmount();

    expect(back).not.toHaveBeenCalled();
    back.mockRestore();
  });
});
