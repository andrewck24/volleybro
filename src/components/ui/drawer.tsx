"use client";

import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import * as React from "react";

import { passBackToLayerAbove } from "@/components/ui/back-gesture";
import {
  keepOpenUnderPopover,
  trackPressUnderPopover,
} from "@/components/ui/keep-open-under-popover";
import type { StyledProps } from "@/components/ui/styled-props";
import { cn } from "@/lib/utils";

const Drawer = ({ onOpenChange, ...props }: DrawerPrimitive.Root.Props) => (
  <DrawerPrimitive.Root
    onOpenChange={keepOpenUnderPopover((open, details) => {
      if (!passBackToLayerAbove(details)) onOpenChange?.(open, details);
    })}
    {...props}
  />
);

const DrawerTrigger = DrawerPrimitive.Trigger;

const DrawerPortal = DrawerPrimitive.Portal;

const DrawerClose = DrawerPrimitive.Close;

const DrawerKeyboardProvider = DrawerPrimitive.VirtualKeyboardProvider;

const DrawerOverlay = ({
  className,
  ...props
}: StyledProps<typeof DrawerPrimitive.Backdrop>) => (
  <DrawerPrimitive.Backdrop
    forceRender
    className={cn(
      "fixed inset-0 z-50 bg-black/80 opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:duration-0",
      className,
    )}
    {...props}
  />
);

const DRAWER_SURFACE_CLASS_NAME =
  "absolute inset-x-0 bottom-0 flex touch-pinch-zoom flex-col rounded-t-[10px] bg-card outline-none transition-[translate] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] after:absolute after:inset-x-0 after:top-full after:h-dvh after:bg-inherit data-swiping:duration-0";

const DrawerContent = ({
  className,
  bottomSpacing = 16,
  ...props
}: StyledProps<typeof DrawerPrimitive.Popup> & {
  bottomSpacing?: 16 | 24;
}) => (
  <DrawerPortal>
    <DrawerOverlay />
    <DrawerPrimitive.Viewport
      data-testid="drawer-viewport"
      onPointerDown={trackPressUnderPopover}
      className="fixed inset-0 z-50"
    >
      <DrawerPrimitive.Popup
        data-slot="DrawerContent"
        className={cn(
          DRAWER_SURFACE_CLASS_NAME,
          "pb-[max(0px,calc(var(--safe-area-inset-bottom)-var(--drawer-bottom-spacing)))]",
          "translate-y-(--drawer-swipe-movement-y) data-ending-style:translate-y-full data-starting-style:translate-y-full",
          bottomSpacing === 24
            ? "[--drawer-bottom-spacing:1.5rem]"
            : "[--drawer-bottom-spacing:1rem]",
          className,
        )}
        {...props}
      />
    </DrawerPrimitive.Viewport>
  </DrawerPortal>
);

const DrawerHandle = () => (
  <span
    aria-hidden
    className="mx-auto mt-2 mb-1.5 block h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/40"
  />
);

const DrawerHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("grid gap-1.5 p-4 text-center sm:text-left", className)}
    {...props}
  />
);
DrawerHeader.displayName = "DrawerHeader";

const DrawerFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("mt-auto flex flex-col gap-2 p-4", className)}
    {...props}
  />
);
DrawerFooter.displayName = "DrawerFooter";

const DrawerTitle = ({
  className,
  ...props
}: StyledProps<typeof DrawerPrimitive.Title>) => (
  <DrawerPrimitive.Title
    className={cn(
      "text-lg leading-none font-semibold tracking-tight",
      className,
    )}
    {...props}
  />
);

const DrawerDescription = ({
  className,
  ...props
}: StyledProps<typeof DrawerPrimitive.Description>) => (
  <DrawerPrimitive.Description
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
);

export {
  Drawer,
  DrawerPortal,
  DrawerOverlay,
  DrawerTrigger,
  DrawerClose,
  DrawerKeyboardProvider,
  DrawerContent,
  DrawerHandle,
  DrawerHeader,
  DrawerFooter,
  DrawerTitle,
  DrawerDescription,
  DRAWER_SURFACE_CLASS_NAME,
};
