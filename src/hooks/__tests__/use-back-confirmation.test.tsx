import { act, renderHook, waitFor } from "@testing-library/react";
import {
  afterBackConfirmation,
  useBackConfirmation,
} from "@/hooks/use-back-confirmation";

const back = () => {
  window.dispatchEvent(new PopStateEvent("popstate"));
};

describe("useBackConfirmation", () => {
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

it("cleans up each guard entry so one back leaves the page", async () => {
  const nextPop = () =>
    new Promise<void>((resolve) =>
      window.addEventListener("popstate", () => resolve(), { once: true }),
    );
  window.history.pushState(null, "", "/back-test-before");
  window.history.pushState(null, "", "/back-test-page");
  const { rerender, unmount } = renderHook(
    ({ active }) => useBackConfirmation(active, () => {}),
    { initialProps: { active: false } },
  );
  for (let i = 0; i < 2; i++) {
    rerender({ active: true });
    rerender({ active: false });
    await new Promise<void>((resolve) => afterBackConfirmation(resolve));
  }
  const popped = nextPop();
  window.history.back();
  await popped;
  expect(window.location.pathname).toBe("/back-test-before");
  unmount();
});

it("finishes removing the guard before starting a simultaneous navigation", async () => {
  window.history.pushState(null, "", "/guard-navigation-source");
  const paths: string[] = [];
  const unrelatedPop = vi.fn();
  const popped = new Promise<void>((resolve) =>
    window.addEventListener("popstate", () => resolve(), {
      capture: true,
      once: true,
    }),
  );
  window.addEventListener("popstate", unrelatedPop);
  const { result, unmount } = renderHook(() =>
    useBackConfirmation(true, () => {}),
  );
  act(() =>
    result.current.leaveWith(() => {
      paths.push(window.location.pathname);
      window.history.pushState(null, "", "/guard-navigation-destination");
    }),
  );
  await Promise.race([
    popped,
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error("Guard traversal was interrupted")),
        500,
      ),
    ),
  ]);
  await waitFor(() =>
    expect(window.location.pathname).toBe("/guard-navigation-destination"),
  );
  expect(paths).toEqual(["/guard-navigation-source"]);
  expect(window.location.pathname).toBe("/guard-navigation-destination");
  expect(unrelatedPop).not.toHaveBeenCalled();
  expect(result.current.confirming).toBe(false);
  window.removeEventListener("popstate", unrelatedPop);
  unmount();
});
