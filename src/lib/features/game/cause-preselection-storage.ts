const KEY_PREFIX = "cause-preselection:";
const ON = "on";
const listeners = new Set<() => void>();

const keyOf = (userId: string) => `${KEY_PREFIX}${userId}`;
const notify = () => listeners.forEach((listener) => listener());

const handleStorage = ({ key }: StorageEvent) => {
  if (key === null || key.startsWith(KEY_PREFIX)) notify();
};

export const localStorageCausePreselection = {
  load(userId: string) {
    try {
      return localStorage.getItem(keyOf(userId)) === ON;
    } catch {
      return false;
    }
  },
  save(userId: string, isOn: boolean) {
    try {
      if (isOn) localStorage.setItem(keyOf(userId), ON);
      else localStorage.removeItem(keyOf(userId));
    } catch {
      return false;
    }
    notify();
    return true;
  },
  subscribe(listener: () => void) {
    if (listeners.size === 0) window.addEventListener("storage", handleStorage);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0)
        window.removeEventListener("storage", handleStorage);
    };
  },
};
