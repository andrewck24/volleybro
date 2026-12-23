"use client";
import {
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from "react";

export const useIgnorePinch = () => {
  const isPinchingRef = useRef(false);
  const pressRef = useRef<MouseEvent | null>(null);

  useEffect(() => {
    const moveBackToPress = ({ target, clientX, clientY }: MouseEvent) =>
      target?.dispatchEvent(
        new MouseEvent("pointermove", { bubbles: true, clientX, clientY }),
      );

    const handleWindowPointerDown = (e: PointerEvent) => {
      if (!e.isPrimary && !isPinchingRef.current && pressRef.current) {
        moveBackToPress(pressRef.current);
      }
      isPinchingRef.current = !e.isPrimary;
      if (e.isPrimary) pressRef.current = null;
    };

    window.addEventListener("pointerdown", handleWindowPointerDown, true);
    return () =>
      window.removeEventListener("pointerdown", handleWindowPointerDown, true);
  }, []);

  const handlePointerDown = (e: ReactPointerEvent) => {
    if (!isPinchingRef.current) {
      pressRef.current = e.nativeEvent;
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  };

  const handlePointerMoveOrUp = (e: ReactPointerEvent) => {
    if (isPinchingRef.current) e.stopPropagation();
  };

  return {
    onPointerDownCapture: handlePointerDown,
    onPointerMoveCapture: handlePointerMoveOrUp,
    onPointerUpCapture: handlePointerMoveOrUp,
  };
};
