import { PENDING_WRITE_BACKGROUND_RETRY_DELAYS_MS } from "@/lib/features/game/pending-writes";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import type { AppDispatch } from "@/lib/redux/store";

export function exhaustPendingWriteRetries(dispatch: AppDispatch, key: string) {
  const failure = pendingWritesActions.flushFailed({
    keys: [key],
    retryable: true,
    lastError: { code: "TRANSIENT", reason: "NETWORK", status: 503 },
  });

  for (
    let attempt = 0;
    attempt <= PENDING_WRITE_BACKGROUND_RETRY_DELAYS_MS.length;
    attempt++
  ) {
    dispatch(failure);
  }
}
