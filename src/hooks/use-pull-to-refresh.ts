"use client";
import { isStandalone } from "@/lib/pwa";
import { RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";

export const SPRING_OVERFLOW_PX = 1;

export class RefreshTimeoutError extends Error {
  constructor() {
    super("refresh timeout");
    this.name = "RefreshTimeoutError";
  }
}

export interface PullToRefreshOptions {
  threshold?: number;
  maxPull?: number;
  resistance?: number;
  pwaOnly?: boolean;
  minRefreshDisplay?: number;
  refreshTimeout?: number;
  onError?: (error: unknown) => void;
}

export interface PullToRefreshState {
  isPulling: boolean;
  isRefreshing: boolean;
  pullDistance: number;
  progress: number;
  refreshError: unknown;
}

function appr(dy: number, max: number, k: number): number {
  return max * (1 - Math.exp((-k * dy) / max));
}

export function usePullToRefresh(
  ref: RefObject<HTMLElement | null>,
  onRefresh: () => Promise<unknown> | unknown,
  options?: PullToRefreshOptions,
): PullToRefreshState {
  const {
    threshold = 80,
    maxPull = 128,
    resistance = 0.4,
    pwaOnly = true,
    minRefreshDisplay = 1000,
    refreshTimeout = 8000,
  } = options ?? {};

  const [state, setState] = useState<PullToRefreshState>({
    isPulling: false,
    isRefreshing: false,
    pullDistance: 0,
    progress: 0,
    refreshError: null,
  });

  const isRefreshingRef = useRef(false);
  const startYRef = useRef(0);
  const dampedRef = useRef(0);
  const gestureCleanupRef = useRef<(() => void) | null>(null);
  const onRefreshRef = useRef(onRefresh);
  const onError = options?.onError;
  const onErrorRef = useRef(onError);
  const mountedRef = useRef(true);

  useLayoutEffect(() => {
    onRefreshRef.current = onRefresh;
    onErrorRef.current = onError;
  }, [onRefresh, onError]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (pwaOnly && !isStandalone()) return;

    const content = ref.current;
    if (!content) return;
    const el = content.closest<HTMLElement>("[data-tab-scroll]") ?? content;

    const onTouchStart = (e: TouchEvent) => {
      if (isRefreshingRef.current) return;
      if (el.scrollTop > SPRING_OVERFLOW_PX) return;
      if (e.target instanceof Element && e.target.closest("header")) return;
      const startTouch = e.touches[0];
      if (!startTouch) return;
      startYRef.current = startTouch.clientY;
      dampedRef.current = 0;
      setState((s) => ({ ...s, refreshError: null }));

      const onTouchMove = (ev: TouchEvent) => {
        const moveTouch = ev.touches[0];
        if (!moveTouch) return;
        const dy = moveTouch.clientY - startYRef.current;
        if (dy <= 0) return;

        const damped = appr(dy, maxPull, resistance);
        dampedRef.current = damped;

        const progress = Math.min(damped / threshold, 1);
        setState((s) => ({
          ...s,
          isPulling: true,
          isRefreshing: false,
          pullDistance: damped,
          progress,
        }));
      };

      const cleanup = () => {
        el.removeEventListener("touchmove", onTouchMove);
        el.removeEventListener("touchend", onTouchEnd);
        el.removeEventListener("touchcancel", onTouchCancel);
        gestureCleanupRef.current = null;
      };

      const onTouchEnd = async () => {
        const currentDy = dampedRef.current;
        cleanup();

        if (currentDy >= threshold && !isRefreshingRef.current) {
          isRefreshingRef.current = true;
          setState((s) => ({
            ...s,
            isPulling: false,
            isRefreshing: true,
            pullDistance: currentDy,
            progress: 1,
          }));

          let minDisplayId: ReturnType<typeof setTimeout> | undefined;
          let timeoutId: ReturnType<typeof setTimeout> | undefined;

          const minDisplayTimer = new Promise<void>((r) => {
            minDisplayId = setTimeout(r, minRefreshDisplay);
          });
          const timeoutTimer = new Promise<never>((_, reject) => {
            timeoutId = setTimeout(
              () => reject(new RefreshTimeoutError()),
              refreshTimeout,
            );
          });

          let refreshError: unknown;
          let didError = false;
          const wrapped = Promise.resolve(onRefreshRef.current()).catch((e) => {
            refreshError = e;
            didError = true;
          });
          try {
            await Promise.race([
              Promise.all([wrapped, minDisplayTimer]),
              timeoutTimer,
            ]);
            if (didError) throw refreshError;
          } catch (error) {
            onErrorRef.current?.(error);
            if (mountedRef.current) {
              setState((s) => ({ ...s, refreshError: error }));
            }
          } finally {
            clearTimeout(minDisplayId);
            clearTimeout(timeoutId);
            isRefreshingRef.current = false;
            if (mountedRef.current) {
              setState((s) => ({
                ...s,
                isPulling: false,
                isRefreshing: false,
                pullDistance: 0,
                progress: 0,
              }));
            }
          }
        } else {
          setState((s) => ({
            ...s,
            isPulling: false,
            isRefreshing: false,
            pullDistance: 0,
            progress: 0,
          }));
        }
      };

      const onTouchCancel = () => {
        cleanup();
        setState((s) => ({
          ...s,
          isPulling: false,
          isRefreshing: false,
          pullDistance: 0,
          progress: 0,
        }));
      };

      el.addEventListener("touchmove", onTouchMove, { passive: true });
      el.addEventListener("touchend", onTouchEnd);
      el.addEventListener("touchcancel", onTouchCancel);
      gestureCleanupRef.current = cleanup;
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      gestureCleanupRef.current?.();
    };
  }, [
    ref,
    threshold,
    maxPull,
    resistance,
    pwaOnly,
    minRefreshDisplay,
    refreshTimeout,
  ]);

  return state;
}
