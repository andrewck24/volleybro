import { UNAUTHORIZED_STATUS } from "@/lib/api/api-client";
import {
  isQueuedBy,
  isRejectedWrite,
  mayBeAttemptedAgain,
  nextAttemptDelayMs,
  writeKey,
} from "@/lib/features/game/pending-writes";
import type {
  PendingEntry,
  PendingWritesState,
  PersistedPendingEntry,
  WriteError,
} from "@/lib/features/game/types";
import {
  createSlice,
  type CaseReducer,
  type PayloadAction,
} from "@reduxjs/toolkit";

const initialState: PendingWritesState = {
  pending: [],
  storageUnavailable: false,
};

const enqueued: CaseReducer<
  PendingWritesState,
  PayloadAction<
    Pick<PendingEntry, "entry" | "gameId" | "setIndex" | "userId" | "isEdit">
  >
> = (state, action) => {
  const { entry, gameId, isEdit } = action.payload;
  const isReplaced = (p: PendingEntry) =>
    p.gameId === gameId &&
    p.entry.id === entry.id &&
    !mayBeAttemptedAgain(p.lastError);
  const replacesCreation = state.pending.some(
    (p) => isReplaced(p) && p.isEdit !== true,
  );
  state.pending = state.pending.filter((p) => !isReplaced(p));
  state.pending.push({
    ...action.payload,
    ...(isEdit === true && !replacesCreation
      ? { isEdit }
      : { isEdit: undefined }),
    attempts: 0,
    nextAttemptAt: Date.now(),
  });
};

const flushSucceeded: CaseReducer<
  PendingWritesState,
  PayloadAction<{ keys: string[] }>
> = (state, action) => {
  const keys = new Set(action.payload.keys);
  state.pending = state.pending.filter((p) => !keys.has(writeKey(p.entry)));
};

const flushFailed: CaseReducer<
  PendingWritesState,
  PayloadAction<{
    keys: string[];
    retryable: boolean;
    lastError?: WriteError;
  }>
> = (state, action) => {
  const { keys: sent, retryable, lastError } = action.payload;
  const keys = new Set(sent);
  for (const item of state.pending) {
    if (!keys.has(writeKey(item.entry))) continue;
    item.attempts += 1;
    const delay = retryable ? nextAttemptDelayMs(item.attempts) : null;
    item.nextAttemptAt = delay === null ? null : Date.now() + delay;
    item.lastError = lastError;
    item.firstFailedAt ??= Date.now();
  }
};

const held: CaseReducer<
  PendingWritesState,
  PayloadAction<{ keys: string[] }>
> = (state, action) => {
  const keys = new Set(action.payload.keys);
  for (const item of state.pending) {
    if (keys.has(writeKey(item.entry))) item.nextAttemptAt = null;
  }
};

const retryRequested: CaseReducer<
  PendingWritesState,
  PayloadAction<{ gameId: string; userId?: string }>
> = (state, action) => {
  const { gameId, userId } = action.payload;
  for (const item of state.pending) {
    if (item.gameId !== gameId || !isQueuedBy(item, userId)) continue;
    if (isRejectedWrite(item)) continue;
    if (item.nextAttemptAt === null) {
      item.nextAttemptAt = Date.now();
    }
  }
};

const sessionConfirmed: CaseReducer<
  PendingWritesState,
  PayloadAction<{ userId: string }>
> = (state, action) => {
  for (const item of state.pending) {
    if (
      isQueuedBy(item, action.payload.userId) &&
      item.lastError?.status === UNAUTHORIZED_STATUS
    ) {
      item.nextAttemptAt = Date.now();
    }
  }
};

const discarded: CaseReducer<
  PendingWritesState,
  PayloadAction<{ gameId: string; entryId: string }>
> = (state, action) => {
  const { gameId, entryId } = action.payload;
  state.pending = state.pending.filter(
    (p) =>
      p.gameId !== gameId ||
      p.entry.id !== entryId ||
      p.isEdit !== true ||
      !isRejectedWrite(p),
  );
};

const rehydrated: CaseReducer<
  PendingWritesState,
  PayloadAction<{ items: PersistedPendingEntry[]; reconcile?: boolean }>
> = (state, action) => {
  const known = new Map(state.pending.map((p) => [writeKey(p.entry), p]));
  const restored = action.payload.items.map((item) => {
    const key = writeKey(item.entry);
    const current = known.get(key);
    known.delete(key);
    return (
      current ?? {
        ...item,
        attempts: 0,
        nextAttemptAt: mayBeAttemptedAgain(item.lastError) ? Date.now() : null,
      }
    );
  });
  state.pending =
    action.payload.reconcile && !state.storageUnavailable
      ? restored
      : [...restored, ...known.values()];
};

const storageUnavailable: CaseReducer<PendingWritesState> = (state) => {
  state.storageUnavailable = true;
};

const pendingWritesSlice = createSlice({
  name: "pendingWrites",
  initialState,
  reducers: {
    enqueued,
    flushSucceeded,
    flushFailed,
    held,
    retryRequested,
    sessionConfirmed,
    discarded,
    rehydrated,
    storageUnavailable,
  },
});

export const pendingWritesActions = pendingWritesSlice.actions;
export type PendingWritesActions = typeof pendingWritesActions;

export default pendingWritesSlice.reducer;
