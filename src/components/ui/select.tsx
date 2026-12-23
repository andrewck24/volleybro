"use client";

import { Select as SelectPrimitive } from "@base-ui/react/select";
import { HiChevronUpDown } from "react-icons/hi2";
import {
  RiArrowDownWideLine,
  RiArrowUpWideLine,
  RiCheckLine,
} from "react-icons/ri";

import { keepOpenOnToast } from "@/components/ui/keep-open-on-toast";
import type { StyledProps } from "@/components/ui/styled-props";
import { cn } from "@/lib/utils";

const Select = <Value,>({
  onOpenChange,
  ...props
}: SelectPrimitive.Root.Props<Value>) => (
  <SelectPrimitive.Root
    onOpenChange={keepOpenOnToast(onOpenChange)}
    {...props}
  />
);

const SelectGroup = SelectPrimitive.Group;

const SelectValue = SelectPrimitive.Value;

const SelectTrigger = ({
  className,
  children,
  ...props
}: StyledProps<typeof SelectPrimitive.Trigger>) => (
  <SelectPrimitive.Trigger
    data-slot="SelectTrigger"
    className={cn(
      "flex h-(--control-size) w-full items-center justify-between rounded-md bg-transparent px-3 py-2 text-lg whitespace-nowrap ring-1 ring-foreground/10 ring-inset placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1",
      className,
    )}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon
      render={<HiChevronUpDown className="size-4 opacity-50" />}
    />
  </SelectPrimitive.Trigger>
);

const SelectScrollUpButton = ({
  className,
  ...props
}: StyledProps<typeof SelectPrimitive.ScrollUpArrow>) => (
  <SelectPrimitive.ScrollUpArrow
    data-slot="SelectScrollUpButton"
    className={cn(
      "top-0 z-10 flex w-full cursor-default items-center justify-center bg-popover py-1",
      className,
    )}
    {...props}
  >
    <RiArrowUpWideLine />
  </SelectPrimitive.ScrollUpArrow>
);

const SelectScrollDownButton = ({
  className,
  ...props
}: StyledProps<typeof SelectPrimitive.ScrollDownArrow>) => (
  <SelectPrimitive.ScrollDownArrow
    data-slot="SelectScrollDownButton"
    className={cn(
      "bottom-0 z-10 flex w-full cursor-default items-center justify-center bg-popover py-1",
      className,
    )}
    {...props}
  >
    <RiArrowDownWideLine />
  </SelectPrimitive.ScrollDownArrow>
);

const SelectContent = ({
  className,
  children,
  ...props
}: StyledProps<typeof SelectPrimitive.Popup>) => (
  <SelectPrimitive.Portal className="relative z-50 *:touch-pinch-zoom">
    <SelectPrimitive.Positioner
      alignItemWithTrigger={false}
      align="start"
      sideOffset={4}
    >
      <SelectPrimitive.Popup
        data-slot="SelectContent"
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          event.preventDefault();
          event.preventBaseUIHandler();
        }}
        className={cn(
          "relative min-w-(--anchor-width) overflow-hidden rounded-md bg-popover text-popover-foreground shadow-md outline-hidden data-closed:animate-out data-closed:fade-out-0 data-closed:fill-mode-forwards data-closed:zoom-out-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
          className,
        )}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.List className="max-h-[min(--spacing(96),var(--available-height))] overflow-y-auto p-1">
          {children}
        </SelectPrimitive.List>
        <SelectScrollDownButton />
      </SelectPrimitive.Popup>
    </SelectPrimitive.Positioner>
  </SelectPrimitive.Portal>
);

const SelectLabel = ({
  className,
  ...props
}: StyledProps<typeof SelectPrimitive.GroupLabel>) => (
  <SelectPrimitive.GroupLabel
    data-slot="SelectLabel"
    className={cn("px-2 py-1.5 text-sm font-semibold", className)}
    {...props}
  />
);

const SelectItem = ({
  className,
  children,
  ...props
}: StyledProps<typeof SelectPrimitive.Item>) => (
  <SelectPrimitive.Item
    data-slot="SelectItem"
    className={cn(
      "relative flex w-full cursor-default items-center rounded-sm py-1.5 pr-8 pl-2 text-lg outline-hidden select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground",
      className,
    )}
    {...props}
  >
    <span className="absolute right-2 flex size-3.5 items-center justify-center">
      <SelectPrimitive.ItemIndicator>
        <RiCheckLine className="size-4" />
      </SelectPrimitive.ItemIndicator>
    </span>
    <SelectPrimitive.ItemText className="flex size-full items-center gap-1 [&>svg]:size-6">
      {children}
    </SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
);

const SelectSeparator = ({
  className,
  ...props
}: StyledProps<typeof SelectPrimitive.Separator>) => (
  <SelectPrimitive.Separator
    data-slot="SelectSeparator"
    className={cn("-mx-1 my-1 h-px bg-muted", className)}
    {...props}
  />
);

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
