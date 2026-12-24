"use client";

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import type { StyledProps } from "@/components/ui/styled-props";
import { cn } from "@/lib/utils";

function ItemGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      role="list"
      data-slot="item-group"
      className={cn("group/item-group flex flex-col gap-2", className)}
      {...props}
    />
  );
}

function ItemSeparator({
  className,
  ...props
}: React.ComponentProps<typeof Separator>) {
  return (
    <Separator
      data-slot="item-separator"
      orientation="horizontal"
      className={cn("my-0", className)}
      {...props}
    />
  );
}

const HAIRLINE_ON_CARD_SURFACE =
  "in-card-surface:inset-ring in-card-surface:inset-ring-foreground/10";

const itemVariants = cva(
  "group/item flex min-h-11 flex-wrap items-center rounded-md text-sm transition-[background-color,color,box-shadow] duration-100 outline-none focus-visible:inset-ring-2 focus-visible:inset-ring-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:inset-ring-0 aria-pressed:hover:bg-primary/90 aria-pressed:focus-visible:ring-4 aria-pressed:focus-visible:inset-ring-2 aria-pressed:focus-visible:ring-primary-foreground aria-pressed:focus-visible:ring-inset [&_a]:transition-colors [&_a]:hover:bg-muted/40 [button&]:w-full [button&]:cursor-pointer [button&]:text-left [button&]:disabled:pointer-events-none [button&]:disabled:opacity-50",
  {
    variants: {
      variant: {
        default: `bg-card text-foreground hover:bg-muted/50 ${HAIRLINE_ON_CARD_SURFACE}`,
        outline: `bg-card text-foreground hover:bg-muted/40 ${HAIRLINE_ON_CARD_SURFACE}`,
        muted:
          "bg-muted/60 text-foreground [a&]:hover:bg-muted/50 [button&]:hover:bg-muted/50",
      },
      size: {
        lg: "gap-4 p-3",
        default: "gap-2.5 p-2",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Item({
  className,
  variant = "default",
  size = "default",
  render,
  ...props
}: StyledProps<"div"> &
  Pick<useRender.ComponentProps<"div">, "render"> &
  VariantProps<typeof itemVariants>) {
  const slotProps = {
    "data-slot": "item",
    "data-variant": variant,
    "data-size": size,
    className: cn(itemVariants({ variant, size, className })),
  };

  return useRender({
    defaultTagName: "div",
    render,
    props: mergeProps<"div">(slotProps, props),
  });
}

const itemMediaVariants = cva(
  "flex shrink-0 items-center justify-center gap-2 group-has-[[data-slot=item-description]]/item:translate-y-0.5 group-has-[[data-slot=item-description]]/item:self-start [&_svg]:pointer-events-none",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        icon: "size-8 rounded-sm bg-muted ring-1 ring-foreground/10 ring-inset [&_svg:not([class*='size-'])]:size-4",
        image:
          "size-10 overflow-hidden rounded-sm [&_img]:size-full [&_img]:object-cover",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function ItemMedia({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof itemMediaVariants>) {
  return (
    <div
      data-slot="item-media"
      data-variant={variant}
      className={cn(itemMediaVariants({ variant, className }))}
      {...props}
    />
  );
}

function ItemAvatar({
  className,
  src,
  alt,
  fallback,
}: {
  className?: string;
  src?: string;
  alt?: string;
  fallback: React.ReactNode;
}) {
  return (
    <Avatar className={cn("size-10", className)}>
      <AvatarImage src={src} alt={alt} />
      <AvatarFallback>{fallback}</AvatarFallback>
    </Avatar>
  );
}

function ItemContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-content"
      className={cn(
        "flex flex-1 flex-col gap-1 [&+[data-slot=item-content]]:flex-none",
        className,
      )}
      {...props}
    />
  );
}

function ItemTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-title"
      className={cn(
        "flex w-fit items-center gap-2 text-body-list font-medium",
        className,
      )}
      {...props}
    />
  );
}

function ItemDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="item-description"
      className={cn(
        "line-clamp-2 text-subheadline font-normal text-balance text-muted-foreground",
        "[&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary-text",
        className,
      )}
      {...props}
    />
  );
}

function ItemActions({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-actions"
      className={cn("flex items-center gap-2", className)}
      {...props}
    />
  );
}

function ItemHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-header"
      className={cn(
        "flex basis-full items-center justify-between gap-2",
        className,
      )}
      {...props}
    />
  );
}

function ItemFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-footer"
      className={cn(
        "flex basis-full items-center justify-start gap-2",
        className,
      )}
      {...props}
    />
  );
}

export {
  Item,
  ItemActions,
  ItemAvatar,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemHeader,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
};
