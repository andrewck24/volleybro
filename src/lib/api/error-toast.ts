import { ApiClientError, UNAUTHORIZED_STATUS } from "@/lib/api/api-client";
import { ERROR_MESSAGES, type ErrorMessage } from "@/lib/api/error-messages";
import { isConnectionError } from "@/lib/api/read-error";
import { RefreshTimeoutError } from "@/hooks/use-pull-to-refresh";

type ToastFn<Shown = unknown> = (opts: {
  title: string;
  description: string;
  variant: "default" | "error";
}) => Shown;

export function resolveErrorDisplay(
  error: unknown,
  serverError = ERROR_MESSAGES.SERVER_ERROR,
): ErrorMessage {
  if (error instanceof RefreshTimeoutError)
    return ERROR_MESSAGES.CONNECTION_ERROR;
  if (!(error instanceof ApiClientError)) return ERROR_MESSAGES.UNKNOWN;
  if (error.status === UNAUTHORIZED_STATUS)
    return ERROR_MESSAGES.SESSION_EXPIRED;
  if (isConnectionError(error)) return ERROR_MESSAGES.CONNECTION_ERROR;
  if (error.status >= 500 || error.code === "UNEXPECTED") return serverError;
  return messageForReason(error.reason);
}

export function messageForReason(reason: string): ErrorMessage {
  const byReason: Record<string, ErrorMessage | undefined> = ERROR_MESSAGES;
  return Object.hasOwn(byReason, reason)
    ? byReason[reason]!
    : ERROR_MESSAGES.UNKNOWN;
}

export function handle401Redirect(
  router: { push: (href: string) => void },
  toast: ToastFn,
): void {
  toast({ ...ERROR_MESSAGES.SESSION_EXPIRED, variant: "error" });
  router.push("/auth/sign-in");
}

export function showErrorToast<Shown>(
  error: unknown,
  toast: ToastFn<Shown>,
): Shown {
  return toast({ ...resolveErrorDisplay(error), variant: "error" });
}
