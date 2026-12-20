"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import { RiAlertLine, RiRefreshLine } from "react-icons/ri";

export function ConnectionErrorState() {
  const { title, description } = ERROR_MESSAGES.CONNECTION_ERROR;

  return (
    <main
      lang="zh-Hant-TW"
      className="grid min-h-dvh place-items-center px-6 py-8"
    >
      <div className="flex w-full max-w-md flex-col items-start gap-4">
        <Alert variant="error">
          <RiAlertLine aria-hidden />
          <AlertTitle>{title}</AlertTitle>
          <AlertDescription>{description}</AlertDescription>
        </Alert>
        <Button variant="outline" onClick={() => window.location.reload()}>
          <RiRefreshLine aria-hidden />
          再試一次
        </Button>
      </div>
    </main>
  );
}
