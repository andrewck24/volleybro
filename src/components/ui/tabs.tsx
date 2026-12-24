"use client";

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";

import type { StyledProps } from "@/components/ui/styled-props";
import { cn } from "@/lib/utils";

const Tabs = ({
  className,
  ...props
}: StyledProps<typeof TabsPrimitive.Root>) => (
  <TabsPrimitive.Root
    data-slot="Tabs"
    className={cn("flex flex-col", className)}
    {...props}
  />
);

const TabsList = ({
  className,
  ...props
}: StyledProps<typeof TabsPrimitive.List>) => (
  <TabsPrimitive.List
    data-slot="TabsList"
    activateOnFocus
    className={cn(
      "mb-1 inline-flex h-10 items-center justify-center bg-card text-lg text-foreground",
      className,
    )}
    {...props}
  />
);

const TabsTrigger = ({
  className,
  ...props
}: StyledProps<typeof TabsPrimitive.Tab>) => (
  <TabsPrimitive.Tab
    data-slot="TabsTrigger"
    className={cn(
      "inline-flex h-full items-center justify-center border-2 border-transparent px-3 py-1 font-medium whitespace-nowrap ring-offset-background transition-all",
      "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden data-disabled:pointer-events-none data-disabled:opacity-50",
      "data-active:border-b-primary data-active:bg-card data-active:text-primary-text",
      className,
    )}
    {...props}
  />
);

const TabsContent = ({
  className,
  ...props
}: StyledProps<typeof TabsPrimitive.Panel>) => (
  <TabsPrimitive.Panel
    data-slot="TabsContent"
    className={cn(
      "flex flex-col gap-2",
      "ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden",
      className,
    )}
    {...props}
  />
);

export { Tabs, TabsContent, TabsList, TabsTrigger };
