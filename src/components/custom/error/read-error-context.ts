"use client";

import type { ReadErrorKind } from "@/lib/api/read-error";
import { createContext } from "react";

export const ReadErrorContext = createContext<{
  report: (error: unknown, key?: string) => void;
  registerInline: (error: unknown) => () => void;
  registerShownKind: (kind: ReadErrorKind) => () => void;
} | null>(null);

export const InlineReadErrorVisibility = createContext(true);

export const CoveredByWindow = createContext(false);
