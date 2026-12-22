import { useCallback, useEffect, useState } from "react";

const SCORE_TIP_KEY = "score-tip-shows";
const MAX_SHOWS = 3;

const loadShows = () => {
  try {
    return Number(localStorage.getItem(SCORE_TIP_KEY));
  } catch {
    return MAX_SHOWS;
  }
};

const saveShows = (shows: number) => {
  try {
    localStorage.setItem(SCORE_TIP_KEY, `${shows}`);
  } catch {}
};

export const useScoreTip = (canShow: boolean) => {
  const [{ shows, isShown }] = useState(() => {
    const shows = loadShows();
    return { shows, isShown: canShow && shows < MAX_SHOWS };
  });
  const [isOpen, setIsOpen] = useState(isShown);

  useEffect(() => {
    if (isShown) saveShows(shows + 1);
  }, [isShown, shows]);

  const dismiss = useCallback(() => setIsOpen(false), []);
  const end = useCallback(() => {
    saveShows(MAX_SHOWS);
    setIsOpen(false);
  }, []);

  return { isOpen, dismiss, end };
};
