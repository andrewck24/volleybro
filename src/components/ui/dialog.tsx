"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { RiCloseLine } from "react-icons/ri";

import { Button, type ButtonProps } from "@/components/ui/button";
import {
  keepOpenUnderPopover,
  trackPressUnderPopover,
} from "@/components/ui/keep-open-under-popover";
import type { StyledProps } from "@/components/ui/styled-props";
import { cn } from "@/lib/utils";

const Dialog = ({ onOpenChange, ...props }: DialogPrimitive.Root.Props) => (
  <DialogPrimitive.Root
    onOpenChange={keepOpenUnderPopover(onOpenChange)}
    {...props}
  />
);

export type DialogRootChangeDetails = DialogPrimitive.Root.ChangeEventDetails;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

const DialogOverlay = ({
  className,
  ...props
}: StyledProps<typeof DialogPrimitive.Backdrop>) => (
  <DialogPrimitive.Backdrop
    forceRender
    data-slot="DialogOverlay"
    data-testid="dialog-overlay"
    onPointerDown={trackPressUnderPopover}
    className={cn(
      "fixed inset-0 z-50 bg-black/80 data-closed:animate-out data-closed:fade-out-0 data-closed:fill-mode-forwards data-open:animate-in data-open:fade-in-0",
      className,
    )}
    {...props}
  />
);

const dialogContentVariants = cva(
  "fixed left-[50%] z-50 flex w-full translate-x-[-50%] translate-y-[-50%] flex-col overflow-hidden rounded-md bg-card shadow-lg outline-hidden duration-200 data-closed:animate-out data-closed:fade-out-0 data-closed:fill-mode-forwards data-closed:slide-out-to-bottom data-closed:zoom-out-95 data-open:animate-in data-open:fade-in-0 data-open:slide-in-from-bottom data-open:zoom-in-95 sm:max-w-lg sm:rounded-lg",
  {
    variants: {
      size: {
        default: "top-[50%] max-h-[85svh] max-w-[90vw]",
        lg: "top-[calc(50%+(var(--safe-area-inset-top)+var(--header-height))/2)] h-[calc(100%-var(--safe-area-inset-top)-var(--header-height))] w-full pb-[max(0px,calc(var(--safe-area-inset-bottom)-var(--dialog-bottom-spacing)))] [--dialog-bottom-spacing:1rem] has-[[data-slot=DialogBody]_[data-slot=DialogFooter]]:[--dialog-bottom-spacing:2rem] sm:max-w-page",
      },
    },
    defaultVariants: { size: "default" },
  },
);

export interface DialogContentProps extends VariantProps<
  typeof dialogContentVariants
> {
  size?: "default" | "lg";
}

const DialogContent = ({
  size,
  className,
  ...props
}: StyledProps<typeof DialogPrimitive.Popup> & DialogContentProps) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Popup
      data-slot="DialogContent"
      className={cn(dialogContentVariants({ size, className }))}
      {...props}
    />
  </DialogPortal>
);

const DialogBody = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    data-slot="DialogBody"
    className={cn(
      "flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-(--page-gutter) pb-4 max-sm:[&>[data-slot=Court]]:-mx-(--page-gutter) max-sm:[&>[data-slot=Court]]:w-[calc(100%+2*var(--page-gutter))]",
      className,
    )}
    {...props}
  />
);

const DialogCloseButton = (props: Omit<ButtonProps, "children">) => (
  <DialogPrimitive.Close
    disabled={props.disabled}
    render={<Button type="button" variant="glass" size="icon" {...props} />}
  >
    <RiCloseLine />
    <span className="sr-only">關閉</span>
  </DialogPrimitive.Close>
);

const DialogHeaderSpacer = () => (
  <div aria-hidden className="size-(--control-size) shrink-0" />
);

export interface DialogHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
}

const DialogHeader = ({
  leading = <DialogCloseButton />,
  trailing = <DialogHeaderSpacer />,
  className,
  children,
  ...props
}: DialogHeaderProps) => (
  <div
    data-slot="DialogHeader"
    className={cn(
      "flex min-h-(--header-height) flex-none flex-row items-center gap-3 px-(--page-gutter) py-2",
      className,
    )}
    {...props}
  >
    <div className="flex shrink-0">{leading}</div>
    <div className="flex min-w-0 flex-1 flex-col items-center justify-center text-center">
      {children}
    </div>
    <div className="flex shrink-0">{trailing}</div>
  </div>
);

const DIALOG_TITLE_CLASS_NAME =
  "text-xl leading-tight font-medium tracking-tight text-balance";

const DialogTitle = ({
  srOnly = false,
  className,
  ...props
}: StyledProps<typeof DialogPrimitive.Title> & {
  srOnly?: boolean;
}) => (
  <DialogPrimitive.Title
    data-slot="DialogTitle"
    className={cn(
      DIALOG_TITLE_CLASS_NAME,
      "text-center",
      srOnly && "sr-only",
      className,
    )}
    {...props}
  />
);

const DialogDescription = ({
  srOnly = false,
  className,
  ...props
}: StyledProps<typeof DialogPrimitive.Description> & {
  srOnly?: boolean;
}) => (
  <DialogPrimitive.Description
    data-slot="DialogDescription"
    className={cn(
      "text-sm text-muted-foreground",
      srOnly && "sr-only",
      className,
    )}
    {...props}
  />
);

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    data-slot="DialogFooter"
    className={cn(
      "flex flex-col-reverse px-4 pt-2 pb-4 sm:flex-row sm:justify-end sm:space-x-2",
      className,
    )}
    {...props}
  />
);

export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
  DIALOG_TITLE_CLASS_NAME,
  dialogContentVariants,
};
