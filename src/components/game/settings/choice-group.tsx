"use client";
import { ReasonedButton } from "@/components/game/reasoned-button";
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
}: ComponentProps<typeof ReasonedButton> & { isChosen: boolean }) => (
  <ReasonedButton
    variant="segmented"
    aria-pressed={isChosen}
    icon={isChosen && <RiCheckLine aria-hidden />}
    className={cn("text-base", className)}
    {...props}
  />
);
