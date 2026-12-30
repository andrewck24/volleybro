"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";

import type { StyledProps } from "@/components/ui/styled-props";
import { cn } from "@/lib/utils";

const Switch = ({
  className,
  ...props
}: StyledProps<typeof SwitchPrimitive.Root>) => (
  <SwitchPrimitive.Root
    data-slot="Switch"
    nativeButton
    render={<button type="button" />}
    className={cn(
      "touch-target relative inline-flex h-8 w-13 shrink-0 cursor-pointer items-center rounded-full bg-muted-foreground p-0.5 transition-colors motion-reduce:transition-none",
      "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-hidden",
      "data-checked:bg-primary data-disabled:cursor-default data-disabled:opacity-50",
      className,
    )}
    {...props}
  >
    <SwitchPrimitive.Thumb className="block size-7 rounded-full bg-card transition-transform data-checked:translate-x-5 data-checked:bg-primary-foreground motion-reduce:transition-none" />
  </SwitchPrimitive.Root>
);

export { Switch };
