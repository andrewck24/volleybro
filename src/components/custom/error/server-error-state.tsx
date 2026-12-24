"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useInlineReadErrors } from "@/hooks/use-inline-read-errors";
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
  useInlineReadErrors([error, additionalError]);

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
