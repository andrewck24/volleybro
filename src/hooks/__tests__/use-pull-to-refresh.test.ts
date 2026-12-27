import {
  RefreshTimeoutError,
  usePullToRefresh,
} from "@/hooks/use-pull-to-refresh";
import { act, renderHook } from "@testing-library/react";

const setStandalone = (standalone: boolean) => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: standalone && query === "(display-mode: standalone)",
    }),
  });
};

function makeTouchEvent(type: string, clientY: number): TouchEvent {
  return new TouchEvent(type, {
    touches: [{ clientY } as Touch],
    changedTouches: [{ clientY } as Touch],
    bubbles: true,
    cancelable: true,
  });
}

describe("usePullToRefresh", () => {
  let el: HTMLDivElement;
  let ref: { current: HTMLDivElement | null };

  beforeEach(() => {
    el = document.createElement("div");
    document.body.appendChild(el);
    ref = { current: el };
    setStandalone(true);
  });

  afterEach(() => {
    document.body.removeChild(el);
    vi.clearAllMocks();
  });

  describe("PWA gating", () => {
    it("returns zero-state and registers no listeners in non-standalone mode", () => {
      setStandalone(false);
      const addEventListenerSpy = vi.spyOn(el, "addEventListener");

      const { result } = renderHook(() => usePullToRefresh(ref, vi.fn()));

      expect(result.current).toEqual({
        isPulling: false,
        isRefreshing: false,
        pullDistance: 0,
        progress: 0,
        refreshError: null,
      });
      expect(addEventListenerSpy).not.toHaveBeenCalled();
    });

    it("registers touchstart listener in standalone mode", () => {
      const addEventListenerSpy = vi.spyOn(el, "addEventListener");

      renderHook(() => usePullToRefresh(ref, vi.fn()));

      expect(addEventListenerSpy).toHaveBeenCalledWith(
        "touchstart",
        expect.any(Function),
        { passive: true },
      );
    });
  });

  describe("DOM mutation", () => {
    it("does not write transform to the ref element on touchmove", () => {
      renderHook(() => usePullToRefresh(ref, vi.fn()));

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 100));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 200));
      });

      expect(el).not.toHaveStyle("transform: translateY(0)");
    });

    it("does not write transition to the ref element on touchend", () => {
      renderHook(() => usePullToRefresh(ref, vi.fn()));

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 100));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 200));
      });
      act(() => {
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true }));
      });

      expect(el).not.toHaveStyle("transition: transform 0.2s ease-out");
    });

    it("does not write any inline style to the consumer content container", () => {
      renderHook(() => usePullToRefresh(ref, vi.fn()));

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 100));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 250));
      });
      act(() => {
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true }));
      });

      expect(el).not.toHaveAttribute("style");
    });
  });

  describe("state updates", () => {
    it("updates pullDistance and progress on touchmove", () => {
      const { result } = renderHook(() =>
        usePullToRefresh(ref, vi.fn(), {
          threshold: 80,
          maxPull: 128,
          resistance: 0.4,
        }),
      );

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 100));
      });

      expect(result.current.isPulling).toBe(true);
      expect(result.current.pullDistance).toBeGreaterThan(0);
      expect(result.current.pullDistance).toBeLessThan(128);
      expect(result.current.progress).toBeGreaterThan(0);
      expect(result.current.progress).toBeLessThanOrEqual(1);
    });

    it("ignores upward pull (negative dy)", () => {
      const { result } = renderHook(() => usePullToRefresh(ref, vi.fn()));

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 100));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 50));
      });

      expect(result.current.pullDistance).toBe(0);
      expect(result.current.isPulling).toBe(false);
    });

    it("resets state on touchend below threshold", () => {
      const onRefresh = vi.fn().mockResolvedValue(undefined);
      const { result } = renderHook(() =>
        usePullToRefresh(ref, onRefresh, { threshold: 80 }),
      );

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 10));
      });
      act(() => {
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true }));
      });

      expect(result.current.isPulling).toBe(false);
      expect(result.current.pullDistance).toBe(0);
      expect(onRefresh).not.toHaveBeenCalled();
    });

    it("clamps progress to 1 when pullDistance exceeds threshold", () => {
      const { result } = renderHook(() =>
        usePullToRefresh(ref, vi.fn(), {
          threshold: 80,
          maxPull: 128,
          resistance: 0.4,
        }),
      );

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 500));
      });

      expect(result.current.progress).toBe(1);
    });

    it("never writes style properties to the ref element (touchcancel path)", () => {
      renderHook(() => usePullToRefresh(ref, vi.fn()));

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 200));
      });

      expect(el).not.toHaveStyle("transform: translateY(0)");
      expect(el).not.toHaveStyle("transition: transform 0.2s ease-out");
      expect(el).not.toHaveAttribute("style");
    });
  });

  describe("minRefreshDisplay", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("keeps isRefreshing true for minRefreshDisplay when onRefresh resolves faster", async () => {
      const onRefresh = vi
        .fn()
        .mockImplementation(
          () => new Promise<void>((resolve) => setTimeout(resolve, 50)),
        );

      const { result } = renderHook(() =>
        usePullToRefresh(ref, onRefresh, {
          threshold: 80,
          minRefreshDisplay: 1000,
        }),
      );

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 315));
      });
      act(() => {
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true }));
      });

      expect(result.current.isRefreshing).toBe(true);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      expect(result.current.isRefreshing).toBe(true);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(700);
      });
      expect(result.current.isRefreshing).toBe(true);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(250);
      });
      expect(result.current.isRefreshing).toBe(false);
    });

    it("waits for onRefresh when it takes longer than minRefreshDisplay", async () => {
      const onRefresh = vi
        .fn()
        .mockImplementation(
          () => new Promise<void>((resolve) => setTimeout(resolve, 1500)),
        );

      const { result } = renderHook(() =>
        usePullToRefresh(ref, onRefresh, {
          threshold: 80,
          minRefreshDisplay: 300,
        }),
      );

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 315));
      });
      act(() => {
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true }));
      });

      expect(result.current.isRefreshing).toBe(true);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(300);
      });
      expect(result.current.isRefreshing).toBe(true);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1200);
      });
      expect(result.current.isRefreshing).toBe(false);
    });
  });

  describe("error handling", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("calls onError and sets refreshError when onRefresh rejects", async () => {
      const cause = new Error("network failure");
      const onRefresh = vi.fn().mockRejectedValue(cause);
      const onError = vi.fn();

      const { result } = renderHook(() =>
        usePullToRefresh(ref, onRefresh, { threshold: 80, onError }),
      );

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 315));
      });
      act(() => {
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true }));
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      expect(onError).toHaveBeenCalledWith(cause);
      expect(result.current.refreshError).toBe(cause);
      expect(result.current.isRefreshing).toBe(false);
    });

    it("uses the latest refresh and error callbacks during a pending gesture", async () => {
      const cause = new Error("latest refresh failed");
      const initialProps = { onRefresh: vi.fn(), onError: vi.fn() };
      const { result, rerender } = renderHook(
        ({ onRefresh, onError }: typeof initialProps) =>
          usePullToRefresh(ref, onRefresh, { threshold: 80, onError }),
        { initialProps },
      );

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
        el.dispatchEvent(makeTouchEvent("touchmove", 315));
      });
      const onError = vi.fn();
      rerender({ onRefresh: vi.fn().mockRejectedValue(cause), onError });

      await act(async () => {
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true }));
        await vi.advanceTimersByTimeAsync(1000);
      });

      expect(result.current.refreshError).toBe(cause);
      expect(onError).toHaveBeenCalledWith(cause);
    });

    it("holds isRefreshing for minRefreshDisplay even when onRefresh rejects fast", async () => {
      const cause = new Error("fast fail");
      const onRefresh = vi
        .fn()
        .mockImplementation(
          () =>
            new Promise<void>((_, reject) =>
              setTimeout(() => reject(cause), 50),
            ),
        );

      const { result } = renderHook(() =>
        usePullToRefresh(ref, onRefresh, {
          threshold: 80,
          minRefreshDisplay: 1000,
        }),
      );

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 315));
      });
      act(() => {
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true }));
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      expect(result.current.isRefreshing).toBe(true);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(950);
      });
      expect(result.current.isRefreshing).toBe(false);
      expect(result.current.refreshError).toBe(cause);
    });

    it("calls onError with RefreshTimeoutError after refreshTimeout ms", async () => {
      const onRefresh = vi
        .fn()
        .mockImplementation(() => new Promise<void>(() => {}));
      const onError = vi.fn();

      const { result } = renderHook(() =>
        usePullToRefresh(ref, onRefresh, {
          threshold: 80,
          refreshTimeout: 8000,
          onError,
        }),
      );

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 315));
      });
      act(() => {
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true }));
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(8000);
      });

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError.mock.calls[0]![0]).toBeInstanceOf(RefreshTimeoutError);
      expect(result.current.refreshError).toBeInstanceOf(RefreshTimeoutError);
    });

    it("resets refreshError to null on the next touchstart", async () => {
      const cause = new Error("fail");
      const onRefresh = vi.fn().mockRejectedValue(cause);

      const { result } = renderHook(() =>
        usePullToRefresh(ref, onRefresh, { threshold: 80 }),
      );

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 315));
      });
      act(() => {
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true }));
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      expect(result.current.refreshError).toBe(cause);

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      expect(result.current.refreshError).toBeNull();
    });

    it("does not call onError when onRefresh resolves successfully", async () => {
      const onRefresh = vi.fn().mockResolvedValue(undefined);
      const onError = vi.fn();

      renderHook(() =>
        usePullToRefresh(ref, onRefresh, {
          threshold: 80,
          onError,
          refreshTimeout: 8000,
        }),
      );

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 315));
      });
      act(() => {
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true }));
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      expect(onError).not.toHaveBeenCalled();
    });

    it("clears all timers after successful refresh (no dangling timeouts)", async () => {
      const onRefresh = vi.fn().mockResolvedValue(undefined);

      renderHook(() =>
        usePullToRefresh(ref, onRefresh, {
          threshold: 80,
          refreshTimeout: 8000,
        }),
      );

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 315));
      });
      act(() => {
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true }));
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe("scroll-top guard", () => {
    let area: HTMLDivElement;

    beforeEach(() => {
      area = document.createElement("div");
      area.dataset.tabScroll = "home";
      area.append(el);
      document.body.append(area);
      area.scrollTop = 100;
    });

    afterEach(() => {
      document.body.append(el);
      area.remove();
    });

    it("does not activate pulling when the tab is scrolled below top", () => {
      const { result } = renderHook(() => usePullToRefresh(ref, vi.fn()));

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 200));
      });

      expect(result.current.isPulling).toBe(false);
      expect(result.current.pullDistance).toBe(0);
    });

    it("still pulls on a short tab resting on its one pixel of overflow", () => {
      area.scrollTop = 1;
      const { result } = renderHook(() => usePullToRefresh(ref, vi.fn()));

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(makeTouchEvent("touchmove", 200));
      });

      expect(result.current.isPulling).toBe(true);
    });

    it.each([
      ["below the content starts", "div", true],
      ["on the page header does not start", "header", false],
    ])("a pull that begins %s one", (_, tag, isPulling) => {
      area.scrollTop = 0;
      const target = document.createElement(tag);
      area.append(target);
      const { result } = renderHook(() => usePullToRefresh(ref, vi.fn()));

      act(() => {
        target.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        target.dispatchEvent(makeTouchEvent("touchmove", 200));
      });

      expect(result.current.isPulling).toBe(isPulling);
    });
  });

  describe("lazy listener attach", () => {
    it("attaches only touchstart at mount", () => {
      const spy = vi.spyOn(el, "addEventListener");
      renderHook(() => usePullToRefresh(ref, vi.fn()));

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith("touchstart", expect.any(Function), {
        passive: true,
      });
    });

    it("removes move/end/cancel listeners after touchend", () => {
      const removeSpy = vi.spyOn(el, "removeEventListener");
      renderHook(() => usePullToRefresh(ref, vi.fn()));

      act(() => {
        el.dispatchEvent(makeTouchEvent("touchstart", 0));
      });
      act(() => {
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true }));
      });

      expect(removeSpy).toHaveBeenCalledWith("touchmove", expect.any(Function));
      expect(removeSpy).toHaveBeenCalledWith("touchend", expect.any(Function));
      expect(removeSpy).toHaveBeenCalledWith(
        "touchcancel",
        expect.any(Function),
      );
    });
  });
});
