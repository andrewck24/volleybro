"use client";
import {
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from "react";

export const useIgnorePinch = () => {
  const isPinchingRef = useRef(false);

  useEffect(() => {
    const handleWindowPointerDown = (e: PointerEvent) => {
      isPinchingRef.current = !e.isPrimary;
    };

    window.addEventListener("pointerdown", handleWindowPointerDown, true);
    return () =>
      window.removeEventListener("pointerdown", handleWindowPointerDown, true);
  }, []);

  const handlePointerDown = (e: ReactPointerEvent) => {
    if (!isPinchingRef.current) return;
    e.preventDefault();
    e.stopPropagation();
  };

  const handlePointerMove = (e: ReactPointerEvent) => {
    if (isPinchingRef.current) e.stopPropagation();
  };

  return {
    onPointerDownCapture: handlePointerDown,
    onPointerMoveCapture: handlePointerMove,
  };
};
