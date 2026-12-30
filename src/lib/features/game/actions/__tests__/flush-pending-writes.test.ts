import { deferred } from "@test/support/gates";
import { HttpResponse } from "msw";
import { ApiClientError } from "@/lib/api/api-client";
import {
  flushPendingWrites,
  toWriteError,
} from "@/lib/features/game/actions/flush-pending-writes";
import { PENDING_WRITE_IMMEDIATE_RETRY_DELAYS_MS } from "@/lib/features/game/pending-writes";
import type { PendingEntry } from "@/lib/features/game/types";

import { answerEntries } from "@test/support/msw/entries";

const entries = [
  { id: "e1", seq: 0, at: "2026-10-27T01:02:03.000Z" },
] as unknown as PendingEntry["entry"][];
const confirmed = { entries: [{ id: "e1" }] };

const transientError = () =>
  new ApiClientError("boom", {
    code: "TRANSIENT",
    reason: "NETWORK_ERROR",
    status: 503,
  });

const advancePastRetryWait = async (delay: number) => {
  await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0));
  await vi.advanceTimersByTimeAsync(delay);
};

const unavailable = () =>
  HttpResponse.json(
    { code: "TRANSIENT", reason: "NETWORK_ERROR" },
    { status: 503 },
  );

describe("flushPendingWrites", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends the whole batch with the set index", async () => {
    const requests = answerEntries(() => HttpResponse.json(confirmed));

    await flushPendingWrites("game-1", 3, entries);

    expect(requests).toEqual([{ si: "3", body: entries }]);
  });

  it("succeeds without retrying when the first attempt succeeds", async () => {
    const requests = answerEntries(() => HttpResponse.json(confirmed));

    const result = await flushPendingWrites("game-1", 0, entries);

    expect(result).toEqual({ ok: true, value: confirmed });
    expect(requests).toHaveLength(1);
  });

  it("retries a retryable failure inline, then succeeds", async () => {
    const requests = answerEntries(unavailable, unavailable, () =>
      HttpResponse.json(confirmed),
    );

    const promise = flushPendingWrites("game-1", 0, entries);
    for (const delay of PENDING_WRITE_IMMEDIATE_RETRY_DELAYS_MS) {
      await advancePastRetryWait(delay);
    }
    const result = await promise;

    expect(result).toEqual({ ok: true, value: confirmed });
    expect(requests.map((r) => r.body)).toEqual([entries, entries, entries]);
  });

  it("starts no retry when sending is stopped after the first response", async () => {
    let isAllowed = true;
    const requests = answerEntries(() => {
      isAllowed = false;
      return unavailable();
    });
    const send = flushPendingWrites("game-1", 0, entries, {
      userId: "recorder",
      canSend: () => isAllowed,
      signal: new AbortController().signal,
    });
    await advancePastRetryWait(PENDING_WRITE_IMMEDIATE_RETRY_DELAYS_MS[0]!);
    expect(await send).toBeUndefined();
    expect(requests).toHaveLength(1);
  });

  it("drops a request without an answer when the caller aborts it", async () => {
    const controller = new AbortController();
    const gate = deferred();
    const requests = answerEntries(() => gate.promise.then(unavailable));
    const send = flushPendingWrites("game-1", 0, entries, {
      userId: "recorder",
      canSend: () => !controller.signal.aborted,
      signal: controller.signal,
    });
    await vi.waitFor(() => expect(requests).toHaveLength(1));

    controller.abort();

    await advancePastRetryWait(PENDING_WRITE_IMMEDIATE_RETRY_DELAYS_MS[0]!);
    expect(await send).toBeUndefined();
    expect(requests).toHaveLength(1);
  });

  it("reports a retryable failure once the inline attempts are exhausted", async () => {
    const requests = answerEntries(unavailable);

    const promise = flushPendingWrites("game-1", 0, entries);
    for (const delay of PENDING_WRITE_IMMEDIATE_RETRY_DELAYS_MS) {
      await advancePastRetryWait(delay);
    }
    const result = await promise;

    expect(result).toMatchObject({ ok: false, retryable: true });
    expect(requests).toHaveLength(
      PENDING_WRITE_IMMEDIATE_RETRY_DELAYS_MS.length + 1,
    );
  });

  it("does not retry a 4xx at all", async () => {
    const requests = answerEntries(() =>
      HttpResponse.json(
        { code: "VALIDATION", reason: "INVALID_INPUT" },
        { status: 400 },
      ),
    );

    const result = await flushPendingWrites("game-1", 0, entries);

    expect(result).toMatchObject({ ok: false, retryable: false });
    expect(requests).toHaveLength(1);
  });
});

describe("toWriteError", () => {
  it("keeps what a later decision can act on, and drops what cannot survive a copy change", () => {
    expect(toWriteError(transientError())).toEqual({
      code: "TRANSIENT",
      reason: "NETWORK_ERROR",
      status: 503,
    });
  });

  it("reports an unrecognised failure as unknown rather than inventing a reason", () => {
    expect(toWriteError(new Error("boom"))).toBeUndefined();
    expect(toWriteError(undefined)).toBeUndefined();
  });
});
