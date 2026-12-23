const watchers: CloseWatcherDouble[] = [];

class CloseWatcherDouble extends EventTarget {
  constructor() {
    super();
    watchers.push(this);
  }

  destroy() {
    const index = watchers.indexOf(this);
    if (index >= 0) watchers.splice(index, 1);
  }
}

Object.defineProperty(navigator, "platform", { value: "Android" });
Object.defineProperty(window, "CloseWatcher", { value: CloseWatcherDouble });

export const pressAndroidBack = () => {
  const watcher = watchers.at(-1);
  if (!watcher) throw new Error("no layer listens for the back gesture");
  const isUnprevented = watcher.dispatchEvent(
    new Event("cancel", { cancelable: true }),
  );
  if (isUnprevented) watcher.destroy();
};
