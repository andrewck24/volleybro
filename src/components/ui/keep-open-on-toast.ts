interface ChangeDetails {
  event: Event;
  cancel: () => void;
}

const isInToast = (target: EventTarget | null | undefined) =>
  target instanceof Element &&
  target.closest('[data-slot="ToastViewport"]') !== null;

export const keepOpenOnToast =
  <Details extends ChangeDetails>(
    onOpenChange?: (open: boolean, details: Details) => void,
  ) =>
  (open: boolean, details: Details) => {
    const { event } = details;
    const isToastPress =
      isInToast(event.target) ||
      (event instanceof FocusEvent && isInToast(event.relatedTarget));
    if (!open && isToastPress) details.cancel();
    else onOpenChange?.(open, details);
  };
