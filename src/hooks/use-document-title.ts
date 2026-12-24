import { useEffect } from "react";

export const useDocumentTitle = (title: string, isShown: boolean) => {
  useEffect(() => {
    if (!isShown) return;
    const previous = document.title;
    document.title = title;
    return () => {
      if (document.title === title) document.title = previous;
    };
  }, [title, isShown]);
};
