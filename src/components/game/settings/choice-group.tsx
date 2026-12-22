"use client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ComponentProps } from "react";
import { RiCheckLine } from "react-icons/ri";

export const ChoiceGroup = ({ className, ...props }: ComponentProps<"div">) => (
  <div
    role="group"
    className={cn("grid grid-cols-2 gap-2", className)}
    {...props}
  />
);

export const Choice = ({
  isChosen,
  className,
  children,
  ...props
}: ComponentProps<typeof Button> & { isChosen: boolean }) => (
  <Button
    type="button"
    variant="segmented"
    aria-pressed={isChosen}
    className={cn("h-auto min-h-12 text-base whitespace-normal", className)}
    {...props}
  >
    {isChosen && <RiCheckLine aria-hidden />}
    {children}
  </Button>
);
