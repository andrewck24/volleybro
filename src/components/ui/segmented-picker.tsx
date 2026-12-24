"use client";

import * as React from "react";
import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";

import type { StyledProps } from "@/components/ui/styled-props";
import { cn } from "@/lib/utils";

const SEGMENT_BOX = "h-7 w-11 rounded-md";

interface SegmentedPickerProps {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  children: React.ReactNode;
  className?: string;
}

const SegmentedPicker = ({
  label,
  value,
  onValueChange,
  children,
  className,
}: SegmentedPickerProps) => {
  const index = React.Children.toArray(children).findIndex(
    (child) =>
      React.isValidElement<{ value?: string }>(child) &&
      child.props.value === value,
  );

  return (
    <RadioGroupPrimitive
      data-slot="SegmentedPicker"
      aria-label={label}
      value={value}
      onValueChange={(next: string) => onValueChange(next)}
      className={cn(
        "relative inline-flex rounded-lg bg-background p-0.5",
        className,
      )}
    >
      {index >= 0 && (
        <span
          aria-hidden
          className={`absolute top-0.5 left-0.5 ${SEGMENT_BOX} bg-primary transition-transform duration-200 ease-out motion-reduce:transition-none`}
          style={{ transform: `translateX(${index * 100}%)` }}
        />
      )}
      {children}
    </RadioGroupPrimitive>
  );
};

const SegmentedPickerItem = ({
  className,
  ...props
}: StyledProps<typeof RadioPrimitive.Root>) => (
  <RadioPrimitive.Root
    nativeButton
    render={<button type="button" />}
    data-slot="SegmentedPickerItem"
    className={cn(
      `touch-target relative z-10 inline-flex ${SEGMENT_BOX} items-center justify-center text-sm font-medium text-foreground transition-colors duration-200 ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-hidden data-checked:text-primary-foreground motion-reduce:transition-none`,
      className,
    )}
    {...props}
  />
);

export { SegmentedPicker, SegmentedPickerItem };
