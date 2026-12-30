"use client";
import { OptionButton } from "@/components/game/option-button";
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
  ...props
}: ComponentProps<typeof OptionButton> & { isChosen: boolean }) => (
  <OptionButton
    variant="segmented"
    aria-pressed={isChosen}
    leadingIcon={isChosen && <RiCheckLine aria-hidden />}
    className={cn("text-base", className)}
    {...props}
  />
);
