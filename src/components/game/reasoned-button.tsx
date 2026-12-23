import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export const ReasonedButton = ({
  icon,
  disabledReason,
  className,
  children,
  ...props
}: ComponentProps<typeof Button> & {
  icon?: ReactNode;
  disabledReason?: string;
}) => (
  <Button
    type="button"
    {...props}
    disabled={disabledReason !== undefined}
    className={cn(
      "h-auto min-h-12 flex-wrap gap-y-0 px-3 whitespace-normal [&>svg]:shrink-0",
      className,
      disabledReason &&
        "border border-dashed border-muted-foreground bg-card text-muted-foreground inset-ring-0 disabled:opacity-100",
    )}
  >
    {icon}
    <span>
      {children}
      {disabledReason && (
        <span className="block text-sm font-normal">{disabledReason}</span>
      )}
    </span>
  </Button>
);
