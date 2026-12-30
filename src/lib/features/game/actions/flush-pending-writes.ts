import { ApiClientError, apiClient } from "@/lib/api/api-client";
import {
  PENDING_WRITE_IMMEDIATE_RETRY_DELAYS_MS,
  isRetryableStatus,
} from "@/lib/features/game/pending-writes";
import type {
  PendingEntry,
  EntryWriteResponse,
  WriteError,
} from "@/lib/features/game/types";
import type { SendAttempt } from "@/lib/features/game/pending-writes/queue";
import { holdWriteRequest } from "@/lib/features/game/pending-writes/sign-out-barrier";
import { EXPECTED_RECORDER_HEADER } from "@/shared/recorder-header";
import { withRetry, type RetryOutcome } from "@/shared/retry";

function isRetryable(error: unknown): boolean {
  return error instanceof ApiClientError && isRetryableStatus(error.status);
}

export function toWriteError(error: unknown): WriteError | undefined {
  return error instanceof ApiClientError
    ? { code: error.code, reason: error.reason, status: error.status }
    : undefined;
}

const STOPPED = Symbol("sending stopped");

export async function flushPendingWrites(
  gameId: string,
  setIndex: number,
  entries: PendingEntry["entry"][],
  attempt?: SendAttempt,
): Promise<RetryOutcome<EntryWriteResponse> | undefined> {
  const result = await withRetry(
    PENDING_WRITE_IMMEDIATE_RETRY_DELAYS_MS,
    isRetryable,
    () =>
      holdWriteRequest(async () => {
        if (attempt && !attempt.canSend()) throw STOPPED;
        return apiClient<EntryWriteResponse>(
          `/api/games/${gameId}/sets/entries?si=${setIndex}`,
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              ...(attempt && { [EXPECTED_RECORDER_HEADER]: attempt.userId }),
            },
            body: JSON.stringify(entries),
            signal: attempt?.signal,
          },
        );
      }),
  );
  return !result.ok && result.error === STOPPED ? undefined : result;
}
