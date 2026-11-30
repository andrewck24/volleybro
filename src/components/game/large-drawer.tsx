import { DrawerContent } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import type { ComponentProps } from "react";

export const LARGE_DRAWER_HEIGHT =
  "h-[calc(100dvh-var(--safe-area-inset-top))]";

export const LargeDrawerContent = ({
  className,
  ...props
}: ComponentProps<typeof DrawerContent>) => (
  <DrawerContent
    className={cn("mx-auto max-w-160", LARGE_DRAWER_HEIGHT, className)}
    {...props}
  />
);
