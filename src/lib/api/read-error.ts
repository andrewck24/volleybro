import { ApiClientError } from "@/lib/api/api-client";

export type ReadErrorKind = "dataNotFound" | "connection" | "server";

export const isRefused = (error: unknown): boolean =>
  error instanceof ApiClientError &&
  (error.code === "AUTHORIZATION" || error.code === "NOT_FOUND");

const isMalformedId = (error: unknown): boolean =>
  error instanceof ApiClientError &&
  error.code === "VALIDATION" &&
  error.details === undefined;

export const isConnectionError = (error: unknown): boolean =>
  error instanceof ApiClientError &&
  (error.reason === "TIMEOUT" || error.reason === "NETWORK_ERROR");

export const isMissing = (error: unknown): boolean =>
  isRefused(error) || isMalformedId(error);

export function kindOfReadError(error: unknown): ReadErrorKind {
  if (isMissing(error)) return "dataNotFound";
  return isConnectionError(error) ? "connection" : "server";
}

export function errorInsteadOf<E>(data: unknown, error: E): E | undefined {
  return data === undefined || isRefused(error) ? error : undefined;
}
