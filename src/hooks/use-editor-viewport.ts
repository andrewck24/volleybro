import { useEffect, useRef, useState } from "react";

type VisibleViewport = { top: number; height: number };

export const useEditorViewport = (isActive: boolean) => {
  const popup = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<VisibleViewport>();

  useEffect(() => {
    const visual = window.visualViewport;
    if (!isActive || !visual) return;

    const handleViewportChange = () => {
      if (visual.scale !== 1 || visual.height >= window.innerHeight) {
        setViewport(undefined);
        return;
      }
      const height = visual.height;
      const top = visual.offsetTop + height / 2;
      setViewport((current) =>
        current?.top === top && current.height === height
          ? current
          : { top, height },
      );
    };

    handleViewportChange();
    visual.addEventListener("resize", handleViewportChange);
    visual.addEventListener("scroll", handleViewportChange);
    return () => {
      visual.removeEventListener("resize", handleViewportChange);
      visual.removeEventListener("scroll", handleViewportChange);
    };
  }, [isActive]);

  useEffect(() => {
    if (!isActive || !viewport) return;

    const frame = requestAnimationFrame(() => {
      const focused = document.activeElement;
      const scroller = focused?.closest<HTMLElement>(
        '[data-slot="DialogBody"]',
      );
      if (!focused || !scroller || !popup.current?.contains(scroller)) return;

      const field = focused.getBoundingClientRect();
      const body = scroller.getBoundingClientRect();
      const padding = Number.parseFloat(
        getComputedStyle(scroller).paddingBottom,
      );
      scroller.scrollTop +=
        Math.max(0, field.bottom - body.bottom + padding) +
        Math.min(0, field.top - body.top);
    });
    return () => cancelAnimationFrame(frame);
  }, [isActive, viewport]);

  return { popup, viewport: isActive ? viewport : undefined };
};
