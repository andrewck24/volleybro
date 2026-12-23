"use client";

import { useContext, useLayoutEffect } from "react";
import {
  InlineReadErrorVisibility,
  ReadErrorContext,
} from "./read-error-context";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import { RiAlertLine, RiRefreshLine } from "react-icons/ri";

interface ServerErrorStateProps {
  error?: unknown;
  additionalError?: unknown;
  onRetry?: () => void;
  className?: string;
}

export function ServerErrorState({
  error,
  additionalError,
  onRetry,
  className,
}: ServerErrorStateProps) {
  const readErrors = useContext(ReadErrorContext);
  const isVisible = useContext(InlineReadErrorVisibility);
  useLayoutEffect(() => {
    if (!readErrors || !isVisible) return;
    const unregister = error ? readErrors.registerInline(error) : undefined;
    const unregisterAdditional = additionalError
      ? readErrors.registerInline(additionalError)
      : undefined;
    return () => {
      unregister?.();
      unregisterAdditional?.();
    };
  }, [readErrors, isVisible, error, additionalError]);

  return (
    <Alert variant="error" className={className}>
      <RiAlertLine />
      <AlertTitle>{ERROR_MESSAGES.SERVER_ERROR.title}</AlertTitle>
      <AlertDescription>
        {ERROR_MESSAGES.SERVER_ERROR.description}
      </AlertDescription>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          <RiRefreshLine />
          再試一次
        </Button>
      )}
    </Alert>
  );
}
