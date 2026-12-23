"use client";
import { useEffect, useRef } from "react";

export const ScoreTip = ({
  onDismiss,
  onEnd,
}: {
  onDismiss: () => void;
  onEnd: () => void;
}) => {
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleTap = ({ target }: Event) => {
      if (!buttonRef.current?.contains(target as Node)) onDismiss();
    };
    document.addEventListener("pointerdown", handleTap, true);
    document.addEventListener("click", handleTap, true);
    return () => {
      document.removeEventListener("pointerdown", handleTap, true);
      document.removeEventListener("click", handleTap, true);
    };
  }, [onDismiss]);

  return (
    <div
      role="note"
      className="pointer-events-none absolute top-full left-1/2 z-20 mt-3 flex w-72 max-w-[calc(100%-2*var(--page-gutter))] -translate-x-1/2 flex-col rounded-md bg-foreground px-3.5 pt-3 pb-1 text-background shadow-md before:absolute before:-top-1.5 before:left-1/2 before:size-3 before:-translate-x-1/2 before:rotate-45 before:bg-foreground"
    >
      <p>點比分，查看這一局的數據總覽。</p>
      <button
        ref={buttonRef}
        type="button"
        onClick={onEnd}
        className="pointer-events-auto min-h-11 self-end rounded-md px-1 font-medium underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-background focus-visible:outline-hidden"
      >
        知道了
      </button>
    </div>
  );
};
