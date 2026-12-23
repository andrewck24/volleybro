import { act } from "@testing-library/react";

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
Object.defineProperty(navigator, "userAgent", {
  value: `${navigator.userAgent} Android`,
});
Object.defineProperty(window, "CloseWatcher", { value: CloseWatcherDouble });

export const pressAndroidBack = ({ canBeRefused = false } = {}) =>
  act(() => {
    const watcher = watchers.at(-1);
    if (!watcher) throw new Error("no layer listens for the back gesture");
    const isAccepted = watcher.dispatchEvent(
      new Event("cancel", { cancelable: canBeRefused }),
    );
    if (!isAccepted) return;
    watcher.destroy();
    watcher.dispatchEvent(new Event("close"));
  });
