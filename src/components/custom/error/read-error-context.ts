"use client";

import { createContext } from "react";

export const ReadErrorContext = createContext<{
  report: (error: unknown, key?: string) => void;
  registerInline: (error: unknown) => () => void;
} | null>(null);

export const InlineReadErrorVisibility = createContext(true);
