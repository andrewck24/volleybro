"use client";

import { Toast } from "@base-ui/react/toast";
import type { ReactElement, ReactNode } from "react";

interface ToastOptions {
  title?: ReactNode;
  description?: ReactNode;
  variant?: "default" | "error";
  action?: ReactElement;
}

export const toastManager =
  Toast.createToastManager<Pick<ToastOptions, "action">>();

const dismiss = (toastId?: string) => toastManager.close(toastId);

function toast({
  title,
  description,
  variant = "default",
  action,
}: ToastOptions) {
  dismiss();
  const id = toastManager.add({
    title,
    description,
    type: variant,
    priority: variant === "error" ? "high" : "low",
    data: { action },
  });

  return { dismiss: () => dismiss(id) };
}

const useToast = () => ({ toast, dismiss });

export { toast, useToast };
