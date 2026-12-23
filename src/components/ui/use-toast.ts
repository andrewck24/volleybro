"use client";

import { Toast } from "@base-ui/react/toast";
import * as React from "react";

interface ToastOptions {
  title?: React.ReactNode;
  description?: React.ReactNode;
  variant?: "default" | "error";
  action?: React.ReactElement;
}

interface ToasterToast extends ToastOptions {
  id: string;
}

export const toastManager =
  Toast.createToastManager<Pick<ToastOptions, "action">>();

const NO_TOASTS: ToasterToast[] = [];

const listeners = new Set<() => void>();

let currentToasts = NO_TOASTS;

const setCurrentToasts = (toasts: ToasterToast[]) => {
  currentToasts = toasts;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const forget = (toastId: string) =>
  setCurrentToasts(currentToasts.filter(({ id }) => id !== toastId));

const dismiss = (toastId?: string) => {
  currentToasts
    .filter(({ id }) => toastId === undefined || id === toastId)
    .forEach(({ id }) => {
      forget(id);
      toastManager.close(id);
    });
};

const toManagerOptions = ({
  title,
  description,
  variant = "default",
  action,
}: ToastOptions) => ({
  title,
  description,
  type: variant,
  priority: variant === "error" ? ("high" as const) : ("low" as const),
  data: { action },
});

function toast(options: ToastOptions) {
  dismiss();
  const id: string = toastManager.add({
    ...toManagerOptions(options),
    onClose: () => forget(id),
  });
  setCurrentToasts([{ ...options, id }]);

  const update = (options: ToastOptions) => {
    toastManager.update(id, toManagerOptions(options));
    setCurrentToasts(
      currentToasts.map((current) =>
        current.id === id ? { ...options, id } : current,
      ),
    );
  };

  return { id, dismiss: () => dismiss(id), update };
}

function useToast() {
  const toasts = React.useSyncExternalStore(
    subscribe,
    () => currentToasts,
    () => NO_TOASTS,
  );

  return { toasts, toast, dismiss };
}

export { toast, useToast };
