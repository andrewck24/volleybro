"use client";

import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import { cva, type VariantProps } from "class-variance-authority";
import { RiCloseLine } from "react-icons/ri";

import { buttonVariants } from "@/components/ui/button";
import type { StyledProps } from "@/components/ui/styled-props";
import { cn } from "@/lib/utils";

const ToastViewport = ({
  className,
  ...props
}: StyledProps<typeof ToastPrimitive.Viewport>) => (
  <ToastPrimitive.Viewport
    data-slot="ToastViewport"
    className={cn(
      "pointer-events-none fixed top-0 z-100 flex max-h-screen w-full flex-col-reverse p-4 sm:top-auto sm:right-0 sm:bottom-0 sm:flex-col md:max-w-105",
      className,
    )}
    {...props}
  />
);

const toastVariants = cva(
  "group pointer-events-auto relative flex w-full items-center justify-between space-x-2 overflow-hidden rounded-md p-4 pr-[calc(var(--control-size)+--spacing(3))] shadow-lg ring-1 ring-foreground/10 transition-all animate-in slide-in-from-top-full data-ending-style:translate-x-(--toast-swipe-movement-x) data-ending-style:animate-out data-ending-style:fade-out-80 data-ending-style:fill-mode-forwards data-ending-style:slide-out-to-right-full sm:slide-in-from-bottom-full",
  {
    variants: {
      variant: {
        default: "bg-background text-foreground",
        error:
          "error group bg-[color-mix(in_oklch,var(--error)_6%,var(--card))] text-error-text ring-error/30 dark:ring-error/50",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

const Toast = ({
  className,
  variant,
  ...props
}: StyledProps<typeof ToastPrimitive.Root> &
  VariantProps<typeof toastVariants>) => (
  <ToastPrimitive.Root
    data-slot="Toast"
    swipeDirection="right"
    onKeyDown={(event) => {
      if (event.key === "Escape") event.stopPropagation();
    }}
    aria-hidden={false}
    aria-live={variant === "error" ? "off" : undefined}
    className={cn(toastVariants({ variant }), className)}
    {...props}
  />
);

const ToastAction = ({
  className,
  ...props
}: StyledProps<typeof ToastPrimitive.Action>) => (
  <ToastPrimitive.Action
    data-slot="ToastAction"
    className={cn(
      "inline-flex h-8 shrink-0 items-center justify-center rounded-md bg-transparent px-3 text-sm font-medium ring-1 ring-foreground/10 transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50",
      className,
    )}
    {...props}
  />
);

const ToastClose = ({
  className,
  ...props
}: StyledProps<typeof ToastPrimitive.Close>) => (
  <ToastPrimitive.Close
    data-slot="ToastClose"
    aria-hidden={false}
    className={cn(
      buttonVariants({ variant: "glass", size: "icon" }),
      "absolute top-1 right-1 text-foreground/50 opacity-0 transition-opacity group-hover:opacity-100 group-[.error]:text-error-text hover:text-foreground focus-visible:opacity-100 focus-visible:group-[.error]:ring-error pointer-coarse:opacity-100",
      className,
    )}
    {...props}
  >
    <RiCloseLine />
    <span className="sr-only">關閉通知</span>
  </ToastPrimitive.Close>
);

const ToastTitle = ({
  className,
  ...props
}: StyledProps<typeof ToastPrimitive.Title>) => (
  <ToastPrimitive.Title
    data-slot="ToastTitle"
    render={<div />}
    className={cn("text-sm font-semibold [&+div]:text-xs", className)}
    {...props}
  />
);

const ToastDescription = ({
  className,
  ...props
}: StyledProps<typeof ToastPrimitive.Description>) => (
  <ToastPrimitive.Description
    data-slot="ToastDescription"
    render={<div />}
    className={cn("text-sm opacity-90 group-[.error]:opacity-100", className)}
    {...props}
  />
);

export {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastTitle,
  ToastViewport,
};
