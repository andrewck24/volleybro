import { useEffect } from "react";

export const useDocumentTitle = (title: string, isShown: boolean) => {
  useEffect(() => {
    if (!isShown) return;
    let replaced = document.title;
    const claim = () => {
      if (document.title === title) return;
      replaced = document.title;
      document.title = title;
    };
    claim();
    const observer = new MutationObserver(claim);
    observer.observe(document.head, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    return () => {
      observer.disconnect();
      if (document.title === title) document.title = replaced;
    };
  }, [title, isShown]);
};
