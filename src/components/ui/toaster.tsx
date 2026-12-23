"use client";

import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import { useEffect, useRef } from "react";

import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast";
import { toastManager } from "@/components/ui/use-toast";

const isInToast = (element: Element | null) =>
  !!element?.closest('[data-slot="ToastViewport"]');

const useReturnFocusToLayer = (isClosing: boolean) => {
  const layerControlRef = useRef<HTMLElement | null>(null);
  const isFocusInToastRef = useRef(false);

  useEffect(() => {
    const trackFocus = ({ target }: FocusEvent) => {
      if (!(target instanceof HTMLElement)) return;
      isFocusInToastRef.current = isInToast(target);
      if (isFocusInToastRef.current) return;
      const isInLayer = target.closest("[role=dialog], [role=alertdialog]");
      layerControlRef.current = isInLayer ? target : null;
    };
    const forgetToastOnceLeft = () =>
      setTimeout(() => {
        isFocusInToastRef.current = isInToast(document.activeElement);
      });
    document.addEventListener("focusin", trackFocus);
    document.addEventListener("focusout", forgetToastOnceLeft);
    return () => {
      document.removeEventListener("focusin", trackFocus);
      document.removeEventListener("focusout", forgetToastOnceLeft);
    };
  }, []);

  useEffect(() => {
    if (!isClosing || !isFocusInToastRef.current) return;
    layerControlRef.current?.focus({ preventScroll: true });
  }, [isClosing]);
};

const ToastList = () => {
  const { toasts } = ToastPrimitive.useToastManager<{
    action?: React.ReactElement;
  }>();
  useReturnFocusToLayer(
    toasts.some(({ transitionStatus }) => transitionStatus === "ending"),
  );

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
