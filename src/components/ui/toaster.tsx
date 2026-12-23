"use client";

import { Toast as ToastPrimitive } from "@base-ui/react/toast";

import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast";
import { toastManager } from "@/components/ui/use-toast";

const ToastList = () => {
  const { toasts } = ToastPrimitive.useToastManager<{
    action?: React.ReactElement;
  }>();

  return toasts.map((toast, index) => (
    <Toast
      key={toast.id}
      toast={toast}
      variant={toast.type === "error" ? "error" : "default"}
      hidden={index > 0}
    >
      <div className="grid gap-1">
        {toast.title && <ToastTitle>{toast.title}</ToastTitle>}
        {toast.description && (
          <ToastDescription>{toast.description}</ToastDescription>
        )}
      </div>
      {toast.data?.action}
      <ToastClose />
    </Toast>
  ));
};

export function Toaster() {
  return (
    <ToastPrimitive.Provider toastManager={toastManager}>
      <ToastPrimitive.Portal>
        <ToastViewport>
          <ToastList />
        </ToastViewport>
      </ToastPrimitive.Portal>
    </ToastPrimitive.Provider>
  );
}
