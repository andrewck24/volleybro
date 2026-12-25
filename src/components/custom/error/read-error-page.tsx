"use client";

import { ErrorPage } from "@/components/custom/error/error-page";
import { useInlineReadErrors } from "@/hooks/use-inline-read-errors";
import { isMissing, kindOfReadError } from "@/lib/api/read-error";

interface ReadErrorPageProps {
  errors: unknown[];
  onRetry: () => void;
  isParentMissing?: boolean;
}

export function ReadErrorPage({
  errors,
  onRetry,
  isParentMissing,
}: ReadErrorPageProps) {
  useInlineReadErrors(errors);
  const state = kindOfReadError(errors.find(isMissing) ?? errors.find(Boolean));

  return (
    <ErrorPage
      state={state}
      onRetry={state === "dataNotFound" ? undefined : onRetry}
      isParentMissing={isParentMissing}
    />
  );
}
