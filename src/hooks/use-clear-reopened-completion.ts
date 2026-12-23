import {
  readSetCompletion,
  setCompletionActions,
} from "@/lib/features/game/set-completion-slice";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
import { useEffect } from "react";

export const useClearReopenedCompletion = (
  gameId: string,
  setIndex: number,
  isSetInProgress: boolean,
) => {
  const dispatch = useAppDispatch();
  const isStale = useAppSelector(
    (state) =>
      isSetInProgress &&
      readSetCompletion(state.setCompletion, gameId, setIndex) !== undefined,
  );

  useEffect(() => {
    if (isStale) dispatch(setCompletionActions.cleared({ gameId, setIndex }));
  }, [dispatch, gameId, isStale, setIndex]);
};
