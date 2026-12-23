"use client";
import { useRef, type PointerEvent as ReactPointerEvent } from "react";

export const useIgnorePinch = () => {
  const isPinchingRef = useRef(false);

  const handlePointerDown = (e: ReactPointerEvent) => {
    isPinchingRef.current = !e.isPrimary;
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
