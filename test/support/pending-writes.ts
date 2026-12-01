import { isUnscheduledWrite } from "@/lib/features/game/pending-writes";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import type { AppStore } from "@/lib/redux/store";

const MAX_FAILURES = 100;

export function exhaustPendingWriteRetries(
  store: Pick<AppStore, "dispatch" | "getState">,
  key: string,
) {
  const failure = pendingWritesActions.flushFailed({
    keys: [key],
    retryable: true,
    lastError: { code: "TRANSIENT", reason: "NETWORK", status: 503 },
  });

  for (let failures = 0; failures < MAX_FAILURES; failures++) {
    store.dispatch(failure);
    if (isUnscheduledWrite(store.getState().pendingWrites, key)) return;
  }
  throw new Error(`${key} still retries after ${MAX_FAILURES} failures`);
}
