"use client";

import { Button, type ButtonProps } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useId, type ReactNode } from "react";
import { RiInformationLine } from "react-icons/ri";

export const OptionButton = ({
  disabledReason,
  leadingIcon,
  className,
  children,
  onClick,
  ...props
}: ButtonProps & { disabledReason?: string; leadingIcon?: ReactNode }) => {
  const reasonId = useId();
  const button = (
    <Button
      type="button"
      {...props}
      aria-disabled={disabledReason ? true : undefined}
      aria-describedby={
        disabledReason
          ? [props["aria-describedby"], reasonId].filter(Boolean).join(" ")
          : props["aria-describedby"]
      }
      onClick={disabledReason ? undefined : onClick}
      className={cn(
        "grid h-auto min-h-12 grid-cols-[1rem_minmax(0,1fr)_1rem] gap-0.5 px-0.75 whitespace-normal",
        disabledReason &&
          "border border-dashed border-muted-foreground bg-card px-0.5 text-muted-foreground inset-ring-0",
        className,
      )}
    >
      <span aria-hidden>{leadingIcon}</span>
      <span>{children}</span>
      <span aria-hidden>{disabledReason && <RiInformationLine />}</span>
    </Button>
  );
  if (!disabledReason) return button;
  return (
    <>
      <span id={reasonId} hidden>
        {disabledReason}
      </span>
      <Popover>
        <PopoverTrigger render={button} />
        <PopoverContent>
          <span>{disabledReason}</span>
        </PopoverContent>
      </Popover>
    </>
  );
};
