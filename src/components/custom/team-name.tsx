import { cn } from "@/lib/utils";

export function TeamName({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  return (
    <span
      className={cn("block max-w-full min-w-0 truncate text-start", className)}
      title={children}
    >
      {children}
    </span>
  );
}
