import {
  resultDestination,
  type ResultChange,
  type ResultDestination,
  type ResultPage,
} from "@/lib/features/game/helpers";
import { useCallback, useLayoutEffect, useRef } from "react";

export type ResultRoute = {
  page: ResultPage;
  setIndex: number;
  onLeave: (destination: Exclude<ResultDestination, "stay">) => void;
};

export const useFollowResult = ({
  route,
  onSavingChange,
  onSettled,
  onSaved,
}: {
  route?: ResultRoute;
  onSavingChange: (isSaving: boolean) => void;
  onSettled: () => void;
  onSaved: (destination: ResultDestination) => void;
}) => {
  const isMounted = useRef(false);
  useLayoutEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  return useCallback(
    async (change: ResultChange | null, save: () => Promise<boolean>) => {
      onSavingChange(true);
      const isSaved = await save();
      if (!isMounted.current) return;

      const destination =
        route && isSaved ? resultDestination(change, route) : "stay";
      const isPageOpening =
        destination !== "stay" && route?.page === "overview";
      if (!isPageOpening) {
        onSavingChange(false);
        onSettled();
      }
      if (!isSaved) return;
      if (!isPageOpening) onSaved(destination);
      if (destination !== "stay") route?.onLeave(destination);
    },
    [onSavingChange, onSettled, onSaved, route],
  );
};
