"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

const Separator = ({
  className,
  orientation = "horizontal",
  content = "",
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  orientation?: "horizontal" | "vertical";
  content?: string;
}) => (
  <div
    data-slot="Separator"
    className={cn(
      "flex basis-[1.25rem] items-center justify-center",
      orientation === "horizontal" ? "flex-row" : "flex-col",
    )}
  >
    <div
      className={cn(
        "flex-1 shrink-0 bg-border",
        orientation === "horizontal" ? "h-[1px]" : "w-[1px]",
        className,
      )}
      {...props}
    />
    {content && (
      <>
        <span className="px-2 text-sm text-muted-foreground">{content}</span>
        <div
          className={cn(
            "flex-1 shrink-0 bg-border",
            orientation === "horizontal" ? "h-[1px]" : "w-[1px]",
            className,
          )}
          {...props}
        />
      </>
    )}
  </div>
);

export { Separator };
