import { useEffect, useSyncExternalStore } from "react";

type Report = { title: string };

let reports: Report[] = [];
const listeners = new Set<() => void>();

const publish = (next: Report[]) => {
  reports = next;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const latestTitle = () => reports.at(-1)?.title;
const noTitle = () => undefined;

export const useReportedTitle = (title: string, isShown: boolean) => {
  useEffect(() => {
    if (!isShown) return;
    const report = { title };
    publish([...reports, report]);
    return () => publish(reports.filter((other) => other !== report));
  }, [title, isShown]);
};

export const useDocumentTitle = (fallback: string) => {
  const title =
    useSyncExternalStore(subscribe, latestTitle, noTitle) ?? fallback;

  useEffect(() => {
    const claim = () => {
      if (document.title !== title) document.title = title;
    };
    claim();
    const observer = new MutationObserver(claim);
    observer.observe(document.head, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [title]);
};
