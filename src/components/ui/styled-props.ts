import type { ComponentProps, ElementType } from "react";

export type StyledProps<T extends ElementType> = Omit<
  ComponentProps<T>,
  "className"
> & { className?: string };
