import {
  InlineReadErrorVisibility,
  ReadErrorContext,
} from "@/components/custom/error/read-error-context";
import type { ReadErrorKind } from "@/lib/api/read-error";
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

export const useShownReadErrorKind = (kind: ReadErrorKind | undefined) => {
  const readErrors = useContext(ReadErrorContext);
  const isVisible = useContext(InlineReadErrorVisibility);
  useLayoutEffect(() => {
    if (!readErrors || !isVisible || !kind) return;
    return readErrors.registerShownKind(kind);
  }, [readErrors, isVisible, kind]);
};

export const useHeldReadError = (
  isHeld: boolean,
  key: string,
  { error, isValidating }: { error: unknown; isValidating: boolean },
) => {
  const readErrors = useContext(ReadErrorContext);
  useInlineReadErrors(isHeld ? [error] : []);
  useEffect(() => {
    if (!isHeld && !isValidating && error) readErrors?.report(error, key);
  }, [isHeld, isValidating, key, error, readErrors]);
};
