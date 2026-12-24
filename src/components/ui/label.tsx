"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const labelVariants = cva(
  "text-sm leading-none font-medium peer-disabled:cursor-not-allowed peer-disabled:opacity-70",
);

const Label = ({
  className,
  ...props
}: React.ComponentProps<"label"> & VariantProps<typeof labelVariants>) => (
  <label
    data-slot="Label"
    className={cn(labelVariants(), className)}
    {...props}
  />
);

export { Label };
