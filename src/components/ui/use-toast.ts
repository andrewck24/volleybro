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

function toast({
  title,
  description,
  variant = "default",
  action,
}: ToastOptions) {
  toastManager.close();
  toastManager.add({
    title,
    description,
    type: variant,
    priority: variant === "error" ? "high" : "low",
    data: { action },
  });
}

const useToast = () => ({ toast });

export { toast, useToast };
