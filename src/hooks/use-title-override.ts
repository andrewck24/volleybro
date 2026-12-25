import { useCallback } from "react";

type Override = { title: string };

let overrides: Override[] = [];
const listeners = new Set<() => void>();

const publish = (next: Override[]) => {
  overrides = next;
  listeners.forEach((listener) => listener());
};

export const titleOverrideStore = {
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  latest: () => overrides.at(-1)?.title,
  onServer: () => undefined,
};

export const useTitleOverride = (title: string, isShown: boolean) =>
  useCallback(() => {
    if (!isShown) return;
    const override = { title };
    publish([...overrides, override]);
    return () => publish(overrides.filter((other) => other !== override));
  }, [title, isShown]);
