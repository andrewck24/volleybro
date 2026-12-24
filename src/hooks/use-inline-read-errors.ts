import {
  InlineReadErrorVisibility,
  ReadErrorContext,
} from "@/components/custom/error/read-error-context";
import { useContext, useLayoutEffect } from "react";

export const useInlineReadErrors = (errors: unknown[]) => {
  const readErrors = useContext(ReadErrorContext);
  const isVisible = useContext(InlineReadErrorVisibility);
  useLayoutEffect(() => {
    if (!readErrors || !isVisible) return;
    const unregister = errors.filter(Boolean).map(readErrors.registerInline);
    return () => unregister.forEach((release) => release());
  });
};
