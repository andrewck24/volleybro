"use client";

import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import * as React from "react";

import { buttonVariants, type ButtonProps } from "@/components/ui/button";
import {
  DIALOG_TITLE_CLASS_NAME,
  DialogOverlay,
  dialogContentVariants,
} from "@/components/ui/dialog";
import type { StyledProps } from "@/components/ui/styled-props";
import { cn } from "@/lib/utils";

const AlertDialog = ({
  canCloseWithEscape = false,
  onOpenChange,
  ...props
}: AlertDialogPrimitive.Root.Props & { canCloseWithEscape?: boolean }) => (
  <AlertDialogPrimitive.Root
    onOpenChange={(open, details) => {
      if (details.reason === "escape-key" && !canCloseWithEscape)
        details.cancel();
      else onOpenChange?.(open, details);
    }}
    {...props}
  />
);

const AlertDialogTrigger = AlertDialogPrimitive.Trigger;

const AlertDialogPortal = AlertDialogPrimitive.Portal;

const AlertDialogOverlay = DialogOverlay;

const CancelRefContext =
  React.createContext<React.RefObject<HTMLButtonElement | null> | null>(null);

const AlertDialogContent = ({
  className,
  ...props
}: StyledProps<typeof AlertDialogPrimitive.Popup>) => {
  const cancelRef = React.useRef<HTMLButtonElement>(null);
  return (
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <CancelRefContext value={cancelRef}>
        <AlertDialogPrimitive.Popup
          data-slot="AlertDialogContent"
          initialFocus={cancelRef}
          className={cn(dialogContentVariants({ className }))}
          {...props}
        />
      </CancelRefContext>
    </AlertDialogPortal>
  );
};

const AlertDialogBody = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    data-slot="AlertDialogBody"
    className={cn(
      "flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 pb-4",
      className,
    )}
    {...props}
  />
);
AlertDialogBody.displayName = "AlertDialogBody";

const AlertDialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    data-slot="AlertDialogHeader"
    className={cn("flex flex-col gap-2 px-4 pt-4 pb-2 text-left", className)}
    {...props}
  />
);
AlertDialogHeader.displayName = "AlertDialogHeader";

const AlertDialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-wrap-reverse gap-2 px-4 pt-2 pb-4 max-sm:*:min-w-[calc(50%-var(--spacing))] max-sm:*:grow max-sm:has-[>:nth-child(3)]:flex-col-reverse sm:flex-nowrap sm:justify-end",
      className,
    )}
    {...props}
  />
);
AlertDialogFooter.displayName = "AlertDialogFooter";

const AlertDialogTitle = ({
  className,
  srOnly = false,
  ...props
}: StyledProps<typeof AlertDialogPrimitive.Title> & {
  srOnly?: boolean;
}) => (
  <AlertDialogPrimitive.Title
    className={cn(DIALOG_TITLE_CLASS_NAME, srOnly && "sr-only", className)}
    {...props}
  />
);

const AlertDialogDescription = ({
  className,
  srOnly = false,
  ...props
}: StyledProps<typeof AlertDialogPrimitive.Description> & {
  srOnly?: boolean;
}) => (
  <AlertDialogPrimitive.Description
    className={cn(
      "text-sm text-muted-foreground",
      srOnly && "sr-only",
      className,
    )}
    {...props}
  />
);

const AlertDialogAction = ({
  className,
  variant,
  ...props
}: StyledProps<typeof AlertDialogPrimitive.Close> &
  Pick<ButtonProps, "variant">) => (
  <AlertDialogPrimitive.Close
    className={cn(buttonVariants({ variant }), className)}
    {...props}
  />
);

const AlertDialogCancel = ({
  className,
  ...props
}: StyledProps<typeof AlertDialogPrimitive.Close>) => (
  <AlertDialogPrimitive.Close
    ref={React.use(CancelRefContext)}
    className={cn(buttonVariants({ variant: "outline" }), className)}
    {...props}
  />
);

export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
};
