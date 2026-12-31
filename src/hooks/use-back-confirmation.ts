"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  dropAbandonedGuardEntry,
  holdBackEntry,
} from "@/hooks/use-match-navigation";

export function useBackConfirmation(active: boolean, onLeave: () => void) {
  const [confirming, setConfirming] = useState(false);
  const leaving = useRef(false);

  useEffect(() => {
    if (!active) return dropAbandonedGuardEntry();
    leaving.current = false;
    return holdBackEntry(() => {
      if (leaving.current) return false;
      setConfirming(true);
      return true;
    });
  }, [active]);

  const confirmLeave = useCallback(() => {
    leaving.current = true;
    setConfirming(false);
    onLeave();
  }, [onLeave]);

  const cancelLeave = useCallback(() => setConfirming(false), []);

  return { confirming, confirmLeave, cancelLeave };
}
