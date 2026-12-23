import type { ChangeDetails } from "@/components/ui/keep-open-under-popover";

const OPEN_LAYERS = [
  "DrawerContent",
  "DialogContent",
  "AlertDialogContent",
  "SelectContent",
  "popover-content",
]
  .map((slot) => `[data-slot="${slot}"][data-open]`)
  .join();

export const passBackToLayerAbove = (details: ChangeDetails) => {
  if (details.reason !== "close-watcher") return false;
  const topLayer = Array.from(
    document.querySelectorAll<HTMLElement>(OPEN_LAYERS),
  ).at(-1);
  if (!topLayer || topLayer.dataset.slot === "DrawerContent") return false;
  details.cancel();
  topLayer.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    }),
  );
  return true;
};
