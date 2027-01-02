import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export const ReasonedButton = ({
  icon,
  className,
  children,
  ...props
}: ComponentProps<typeof Button> & { icon?: ReactNode }) => (
  <Button
    type="button"
    {...props}
    className={cn(
      "h-auto min-h-12 flex-wrap gap-y-0 px-3 whitespace-normal [&>svg]:shrink-0",
      className,
    )}
  >
    {icon}
    <span>{children}</span>
  </Button>
);
