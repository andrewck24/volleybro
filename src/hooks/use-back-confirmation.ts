"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const guardKey = "__volleyBackGuard";
let pendingRemoval: Promise<void> | undefined;

export function afterBackConfirmation(navigate: () => void) {
  if (pendingRemoval) void pendingRemoval.then(navigate);
  else navigate();
}

export function useBackConfirmation(active: boolean, onLeave: () => void) {
  const [confirming, setConfirming] = useState(false);
  const leaving = useRef(false);
  const release = useRef<() => void>(() => {});

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let armed = false;
    const marker = crypto.randomUUID();
    leaving.current = false;

    const arm = () => {
      if (disposed) return;
      window.history.pushState(
        { [guardKey]: marker },
        "",
        window.location.href,
      );
      armed = true;
    };
    const onPopState = () => {
      if (leaving.current) return;
      arm();
      setConfirming(true);
    };
    afterBackConfirmation(() => {
      if (disposed) return;
      arm();
      window.addEventListener("popstate", onPopState);
    });
    const remove = () => {
      if (disposed) return;
      disposed = true;
      window.removeEventListener("popstate", onPopState);
      if (!armed || window.history.state?.[guardKey] !== marker) return;
      pendingRemoval = new Promise<void>((resolve) => {
        window.addEventListener(
          "popstate",
          (event) => {
            event.stopImmediatePropagation();
            pendingRemoval = undefined;
            resolve();
          },
          { once: true, capture: true },
        );
        window.history.back();
      });
    };
    release.current = remove;
    return remove;
  }, [active]);

  const leaveWith = useCallback((navigate: () => void) => {
    leaving.current = true;
    setConfirming(false);
    release.current();
    afterBackConfirmation(navigate);
  }, []);
  const confirmLeave = useCallback(
    () => leaveWith(onLeave),
    [leaveWith, onLeave],
  );
  const cancelLeave = useCallback(() => setConfirming(false), []);

  return { confirming, confirmLeave, cancelLeave, leaveWith };
}
