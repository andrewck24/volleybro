export interface ChangeDetails {
  reason: string;
  cancel: () => void;
}

let hasPressClosedPopover = false;

export const trackPressUnderPopover = () => {
  hasPressClosedPopover =
    document.querySelector('[data-slot="popover-content"][data-open]') !== null;
};

export const keepOpenUnderPopover =
  <Details extends ChangeDetails>(
    onOpenChange?: (open: boolean, details: Details) => void,
  ) =>
  (open: boolean, details: Details) => {
    if (details.reason === "outside-press" && hasPressClosedPopover)
      details.cancel();
    else onOpenChange?.(open, details);
  };
