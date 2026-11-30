import { EntryType } from "@/entities/game";
import {
  PENDING_WRITE_BACKGROUND_RETRY_DELAYS_MS,
  deriveSyncStatus,
  writeKey,
} from "@/lib/features/game/pending-writes";
import pendingWritesReducer, {
  pendingWritesActions,
} from "@/lib/features/game/pending-writes-slice";
import type {
  PendingEntry,
  PendingWritesState,
} from "@/lib/features/game/types";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

const entry = (id: string) =>
  ({
    type: EntryType.RALLY,
    id,
    seq: 0,
    win: true,
    home: {},
    away: {},
  }) as PendingEntry["entry"];

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(1_000_000);
});

afterEach(() => {
  jest.useRealTimers();
});

describe("pendingWrites reducer", () => {
  it("enqueues a fresh entry at attempt 0, due immediately", () => {
    const state = pendingWritesReducer(
      undefined,
      pendingWritesActions.enqueued({
        entry: entry("e1"),
        gameId: "game-1",
        setIndex: 0,
      }),
    );

    expect(state.pending).toEqual([
      {
        entry: entry("e1"),
        gameId: "game-1",
        setIndex: 0,
        attempts: 0,
        nextAttemptAt: Date.now(),
      },
    ]);
    expect(deriveSyncStatus(state, "game-1")).toBe("syncing");
  });

  it("flushSucceeded removes only the confirmed ids", () => {
    const seeded: PendingWritesState = {
      storageUnavailable: false,
      pending: [
        {
          entry: entry("e1"),
          gameId: "game-1",
          setIndex: 0,
          attempts: 0,
          nextAttemptAt: Date.now(),
        },
        {
          entry: entry("e2"),
          gameId: "game-1",
          setIndex: 0,
          attempts: 0,
          nextAttemptAt: Date.now(),
        },
      ],
    };

    const state = pendingWritesReducer(
      seeded,
      pendingWritesActions.flushSucceeded({ keys: ["e1"] }),
    );

    expect(state.pending.map((p) => p.entry.id)).toEqual(["e2"]);
  });

  describe("when a newer write of the same entry was staged during a flush", () => {
    const sent = { ...entry("e1"), at: "2026-01-01T10:00:00.000Z" };
    const newer = { ...entry("e1"), at: "2026-01-01T10:00:05.000Z" };
    const seeded = (): PendingWritesState => ({
      storageUnavailable: false,
      pending: [sent, newer].map((queued) => ({
        entry: queued,
        gameId: "game-1",
        setIndex: 0,
        attempts: 0,
        nextAttemptAt: Date.now(),
      })),
    });

    it("flushSucceeded keeps the newer write queued", () => {
      const state = pendingWritesReducer(
        seeded(),
        pendingWritesActions.flushSucceeded({ keys: [writeKey(sent)] }),
      );

      expect(state.pending.map((p) => p.entry.at)).toEqual([newer.at]);
    });

    it("flushFailed counts the attempt only against the write that was sent", () => {
      const state = pendingWritesReducer(
        seeded(),
        pendingWritesActions.flushFailed({
          keys: [writeKey(sent)],
          retryable: true,
        }),
      );

      expect(state.pending.map((p) => p.attempts)).toEqual([1, 0]);
    });
  });

  it("flushFailed schedules the next background delay by attempt count", () => {
    const seeded: PendingWritesState = {
      storageUnavailable: false,
      pending: [
        {
          entry: entry("e1"),
          gameId: "game-1",
          setIndex: 0,
          attempts: 0,
          nextAttemptAt: Date.now(),
        },
      ],
    };

    let state = pendingWritesReducer(
      seeded,
      pendingWritesActions.flushFailed({
        keys: ["e1"],
        retryable: true,
      }),
    );

    expect(state.pending[0]!.attempts).toBe(1);
    expect(state.pending[0]!.nextAttemptAt).toBe(
      Date.now() + PENDING_WRITE_BACKGROUND_RETRY_DELAYS_MS[0]!,
    );

    for (let i = 1; i < PENDING_WRITE_BACKGROUND_RETRY_DELAYS_MS.length; i++) {
      state = pendingWritesReducer(
        state,
        pendingWritesActions.flushFailed({
          keys: ["e1"],
          retryable: true,
        }),
      );
      expect(state.pending[0]!.nextAttemptAt).toBe(
        Date.now() + PENDING_WRITE_BACKGROUND_RETRY_DELAYS_MS[i]!,
      );
    }

    state = pendingWritesReducer(
      state,
      pendingWritesActions.flushFailed({
        keys: ["e1"],
        retryable: true,
      }),
    );
    expect(state.pending[0]!.nextAttemptAt).toBeNull();
    expect(deriveSyncStatus(state, "game-1")).toBe("unsent");
  });

  it("records why the last attempt failed, and keeps no reason before one has", () => {
    const enqueued = pendingWritesReducer(
      undefined,
      pendingWritesActions.enqueued({
        entry: entry("e1"),
        gameId: "game-1",
        setIndex: 0,
      }),
    );
    expect(enqueued.pending[0]!.lastError).toBeUndefined();

    const failed = pendingWritesReducer(
      enqueued,
      pendingWritesActions.flushFailed({
        keys: ["e1"],
        retryable: false,
        lastError: {
          code: "AUTHENTICATION",
          reason: "SESSION_REQUIRED",
          status: 401,
        },
      }),
    );
    expect(failed.pending[0]!.lastError).toEqual({
      code: "AUTHENTICATION",
      reason: "SESSION_REQUIRED",
      status: 401,
    });

    const failedAgain = pendingWritesReducer(
      failed,
      pendingWritesActions.flushFailed({
        keys: ["e1"],
        retryable: true,
      }),
    );
    expect(failedAgain.pending[0]!.lastError).toBeUndefined();
  });

  it("dates an entry from its first failure, not its latest attempt", () => {
    let state = pendingWritesReducer(
      undefined,
      pendingWritesActions.enqueued({
        entry: entry("e1"),
        gameId: "game-1",
        setIndex: 0,
      }),
    );
    state = pendingWritesReducer(
      state,
      pendingWritesActions.flushFailed({
        keys: ["e1"],
        retryable: false,
      }),
    );
    const first = state.pending[0]!.firstFailedAt;
    expect(first).toBe(Date.now());

    jest.setSystemTime(Date.now() + 60_000);
    state = pendingWritesReducer(
      state,
      pendingWritesActions.flushFailed({
        keys: ["e1"],
        retryable: false,
      }),
    );
    expect(state.pending[0]!.firstFailedAt).toBe(first);
  });

  it("leaves no failure reason behind once the entry is confirmed", () => {
    const seeded: PendingWritesState = {
      storageUnavailable: false,
      pending: [
        {
          entry: entry("e1"),
          gameId: "game-1",
          setIndex: 0,
          attempts: 3,
          nextAttemptAt: null,
          lastError: {
            code: "TRANSIENT",
            reason: "NETWORK_ERROR",
            status: 503,
          },
        },
      ],
    };

    const state = pendingWritesReducer(
      seeded,
      pendingWritesActions.flushSucceeded({ keys: ["e1"] }),
    );

    expect(state.pending).toEqual([]);
  });

  it("flushFailed marks a non-retryable error as failed immediately, no backoff", () => {
    const seeded: PendingWritesState = {
      storageUnavailable: false,
      pending: [
        {
          entry: entry("e1"),
          gameId: "game-1",
          setIndex: 0,
          attempts: 0,
          nextAttemptAt: Date.now(),
        },
      ],
    };

    const state = pendingWritesReducer(
      seeded,
      pendingWritesActions.flushFailed({
        keys: ["e1"],
        retryable: false,
      }),
    );

    expect(state.pending[0]!.attempts).toBe(1);
    expect(state.pending[0]!.nextAttemptAt).toBeNull();
  });

  it("held stops scheduling a write without counting an attempt or erasing why it last failed", () => {
    const lastError = {
      code: "AUTHENTICATION" as const,
      reason: "SESSION_REQUIRED",
      status: 401,
    };
    const seeded: PendingWritesState = {
      storageUnavailable: false,
      pending: [
        {
          entry: entry("e1"),
          gameId: "game-1",
          setIndex: 0,
          attempts: 1,
          nextAttemptAt: Date.now(),
          lastError,
          firstFailedAt: 123,
        },
      ],
    };

    const state = pendingWritesReducer(
      seeded,
      pendingWritesActions.held({ keys: ["e1"] }),
    );

    expect(state.pending[0]).toEqual({
      ...seeded.pending[0],
      nextAttemptAt: null,
    });
  });

  it("retryRequested only resets items whose backoff is exhausted", () => {
    const seeded: PendingWritesState = {
      storageUnavailable: false,
      pending: [
        {
          entry: entry("e1"),
          gameId: "game-1",
          setIndex: 0,
          attempts: 3,
          nextAttemptAt: null,
        },
        {
          entry: entry("e2"),
          gameId: "game-1",
          setIndex: 0,
          attempts: 1,
          nextAttemptAt: Date.now() + 5000,
        },
      ],
    };

    const state = pendingWritesReducer(
      seeded,
      pendingWritesActions.retryRequested({ gameId: "game-1" }),
    );

    expect(state.pending[0]!.attempts).toBe(3);
    expect(state.pending[0]!.nextAttemptAt).toBe(Date.now());
    expect(state.pending[1]!.nextAttemptAt).toBe(
      seeded.pending[1]!.nextAttemptAt,
    );
  });

  it("retryRequested only resets the requesting game's exhausted items", () => {
    const seeded: PendingWritesState = {
      storageUnavailable: false,
      pending: [
        {
          entry: entry("e1"),
          gameId: "game-1",
          setIndex: 0,
          attempts: 3,
          nextAttemptAt: null,
        },
        {
          entry: entry("e2"),
          gameId: "game-2",
          setIndex: 0,
          attempts: 3,
          nextAttemptAt: null,
        },
      ],
    };

    const state = pendingWritesReducer(
      seeded,
      pendingWritesActions.retryRequested({ gameId: "game-1" }),
    );

    expect(state.pending[0]!.nextAttemptAt).toBe(Date.now());
    expect(state.pending[1]!.nextAttemptAt).toBeNull();
  });
});

describe("pending order", () => {
  const seeded: PendingWritesState = {
    storageUnavailable: false,
    pending: [
      {
        entry: entry("e1"),
        gameId: "game-1",
        setIndex: 0,
        attempts: 0,
        nextAttemptAt: Date.now(),
      },
    ],
  };

  it("appends an enqueued entry after what is already queued", () => {
    const state = pendingWritesReducer(
      seeded,
      pendingWritesActions.enqueued({
        entry: entry("e2"),
        gameId: "game-1",
        setIndex: 0,
      }),
    );

    expect(state.pending.map((p) => p.entry.id)).toEqual(["e1", "e2"]);
  });

  it("replaces a failed entry with the corrected one under the same id", () => {
    const failed: PendingWritesState = {
      storageUnavailable: false,
      pending: [
        {
          ...seeded.pending[0]!,
          attempts: 1,
          nextAttemptAt: null,
          lastError: {
            code: "VALIDATION",
            reason: "INVALID_SUBSTITUTION",
            status: 400,
          },
        },
      ],
    };

    const state = pendingWritesReducer(
      failed,
      pendingWritesActions.enqueued({
        entry: { ...entry("e1"), win: false } as PendingEntry["entry"],
        gameId: "game-1",
        setIndex: 0,
      }),
    );

    expect(state.pending).toHaveLength(1);
    expect(state.pending[0]).toMatchObject({
      entry: { id: "e1", win: false },
      attempts: 0,
    });
    expect(state.pending[0]!.lastError).toBeUndefined();
  });

  it("keeps an entry that may still be sent when the same id is queued again", () => {
    const state = pendingWritesReducer(
      seeded,
      pendingWritesActions.enqueued({
        entry: entry("e1"),
        gameId: "game-1",
        setIndex: 0,
      }),
    );

    expect(state.pending.map((p) => p.entry.id)).toEqual(["e1", "e1"]);
  });

  it("puts restored entries ahead of what is in memory", () => {
    const state = pendingWritesReducer(
      seeded,
      pendingWritesActions.rehydrated({
        items: [{ entry: entry("e0"), gameId: "game-1", setIndex: 0 }],
      }),
    );

    expect(state.pending.map((p) => p.entry.id)).toEqual(["e0", "e1"]);
  });
});
