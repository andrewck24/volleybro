import { act } from "@testing-library/react/pure";
import { setImmediate as nextTurn } from "node:timers/promises";

const pendingReads = new Set<Promise<Response>>();
let interceptedFetch: typeof fetch;

export async function settleReads() {
  while (pendingReads.size > 0) {
    await act(async () => {
      await Promise.allSettled(pendingReads);
      await nextTurn();
    });
  }
}

export function startTrackingReads() {
  interceptedFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const method =
      init?.method ?? (input instanceof Request ? input.method : "GET");
    const request = interceptedFetch(input, init);
    if (method.toUpperCase() !== "GET") return request;

    pendingReads.add(request);
    return request.finally(() => {
      pendingReads.delete(request);
    });
  };
}

export function stopTrackingReads() {
  globalThis.fetch = interceptedFetch;
}
