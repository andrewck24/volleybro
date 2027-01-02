"use client";
import { Button, type ButtonProps } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useId, type ComponentProps } from "react";
import { RiCheckLine, RiInformationLine } from "react-icons/ri";

export const ChoiceGroup = ({ className, ...props }: ComponentProps<"div">) => (
  <div
    role="group"
    className={cn("grid grid-cols-2 gap-2", className)}
    {...props}
  />
);

export const Choice = ({
  isChosen,
  disabledReason,
  className,
  children,
  onClick,
  ...props
}: ButtonProps & { isChosen: boolean; disabledReason?: string }) => {
  const reasonId = useId();
  const button = (
    <Button
      type="button"
      variant="segmented"
      aria-pressed={isChosen}
      {...props}
      aria-disabled={disabledReason ? true : undefined}
      aria-describedby={disabledReason ? reasonId : undefined}
      onClick={disabledReason ? undefined : onClick}
      className={cn(
        "grid h-auto min-h-12 grid-cols-[1rem_minmax(0,1fr)_1rem] gap-0.5 px-2 text-base whitespace-normal",
        disabledReason &&
          "border border-dashed border-muted-foreground bg-card px-1.75 text-muted-foreground inset-ring-0",
        className,
      )}
    >
      <span aria-hidden>{isChosen && <RiCheckLine />}</span>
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
