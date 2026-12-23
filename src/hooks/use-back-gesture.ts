import { useEffect, useEffectEvent } from "react";

interface CloseWatcher extends EventTarget {
  destroy: () => void;
}

const createCloseWatcher = () => {
  if (!/android/i.test(navigator.userAgent)) return null;
  const { CloseWatcher } = window as Window & {
    CloseWatcher?: new () => CloseWatcher;
  };
  return CloseWatcher ? new CloseWatcher() : null;
};

export function useBackGesture({
  isOpen,
  isBlocked = false,
  onBack,
}: {
  isOpen: boolean;
  isBlocked?: boolean;
  onBack: () => void;
}) {
  const handleCancel = useEffectEvent((event: Event) => {
    if (isBlocked) event.preventDefault();
  });
  const handleClose = useEffectEvent(() => {
    if (!isBlocked) onBack();
  });

  useEffect(() => {
    if (!isOpen) return;
    const watcher = createCloseWatcher();
    if (!watcher) return;
    watcher.addEventListener("cancel", (event) => handleCancel(event));
    watcher.addEventListener("close", () => handleClose());
    return () => watcher.destroy();
  }, [isOpen, isBlocked]);
}
