import {
  InlineReadErrorVisibility,
  ReadErrorContext,
} from "@/components/custom/error/read-error-context";
import { useContext, useEffect, useLayoutEffect } from "react";

export const useInlineReadErrors = (errors: unknown[]) => {
  const readErrors = useContext(ReadErrorContext);
  const isVisible = useContext(InlineReadErrorVisibility);
  useLayoutEffect(() => {
    if (!readErrors || !isVisible) return;
    const unregister = errors.filter(Boolean).map(readErrors.registerInline);
    return () => unregister.forEach((release) => release());
  });
};

export const useHeldReadError = (
  isHeld: boolean,
  key: string,
  error: unknown,
) => {
  const readErrors = useContext(ReadErrorContext);
  useInlineReadErrors(isHeld ? [error] : []);
  useEffect(() => {
    if (!isHeld && error) readErrors?.report(error, key);
  }, [isHeld, key, error, readErrors]);
};
