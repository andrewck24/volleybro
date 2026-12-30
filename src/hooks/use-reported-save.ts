import type { ResultChange } from "@/lib/features/game/helpers";
import { useLayoutEffect, useRef } from "react";

export type SavedHandler = (change: ResultChange | null) => "leaving" | void;

export type SaveReports = {
  onSavingChange: (isSaving: boolean) => void;
  onSaved: SavedHandler;
};

export const useReportedSave = ({
  onSavingChange,
  onSettled,
  onSaved,
}: SaveReports & { onSettled: () => void }) => {
  const isMounted = useRef(false);
  useLayoutEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  return async (change: ResultChange | null, save: () => Promise<boolean>) => {
    onSavingChange(true);
    const isSaved = await save();
    if (!isMounted.current) return;
    if (isSaved && onSaved(change) === "leaving") return;
    onSavingChange(false);
    onSettled();
  };
};
