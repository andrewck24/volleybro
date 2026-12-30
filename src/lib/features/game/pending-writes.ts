import {
  isSeqChanged,
  openMatchWithEntries,
  upsertEntries,
  withDerivedResults,
} from "@/entities/game";
import { UNAUTHORIZED_STATUS } from "@/lib/api/api-client";
import type {
  GameView,
  PendingEntry,
  PendingWritesState,
  PersistedPendingEntry,
  WriteError,
} from "@/lib/features/game/types";

export const isRetryableStatus = (status: number): boolean => status >= 500;

export const mayBeAttemptedAgain = (lastError?: WriteError): boolean =>
  lastError === undefined || isRetryableStatus(lastError.status);

export const isRejectedWrite = ({
  lastError,
}: Pick<PendingEntry, "lastError">): boolean =>
  lastError !== undefined &&
  lastError.status !== UNAUTHORIZED_STATUS &&
  !isRetryableStatus(lastError.status);

export const isRejectedCreation = (
  item: Pick<PendingEntry, "lastError" | "isEdit">,
): boolean => isRejectedWrite(item) && item.isEdit !== true;

export const writesToSend = (items: readonly PendingEntry[]): PendingEntry[] =>
  items.some(isRejectedCreation)
    ? []
    : items.filter((item) => !isRejectedWrite(item));

export const isBlockedSet = (
  state: PendingWritesState,
  gameId: string,
  setIndex: number,
): boolean =>
  state.pending.some(
    (p) =>
      p.gameId === gameId && p.setIndex === setIndex && isRejectedCreation(p),
  );

export type FailedWriteAction = "retry" | "discard" | "fix";

export const failedWriteAction = (
  state: PendingWritesState,
  entryId: string,
): FailedWriteAction | null => {
  if (!hasFailedWrite(state, entryId)) return null;
  const rejected = state.pending.find(
    (p) => p.entry.id === entryId && isRejectedWrite(p),
  );
  if (!rejected) return "retry";
  return rejected.isEdit === true ? "discard" : "fix";
};

export type SyncStatus =
  | "unwritable"
  | "synced"
  | "failed"
  | "unsent"
  | "syncing";

export const PENDING_WRITE_UNSENT_ATTEMPTS = 2;

export const deriveSyncStatus = (
  state: PendingWritesState,
  gameId: string,
): SyncStatus => {
  if (state.storageUnavailable) return "unwritable";

  const pending = state.pending.filter((p) => p.gameId === gameId);
  if (pending.length === 0) return "synced";
  if (pending.some((p) => !mayBeAttemptedAgain(p.lastError))) return "failed";
  if (pending.some((p) => p.attempts >= PENDING_WRITE_UNSENT_ATTEMPTS))
    return "unsent";
  return "syncing";
};

const hasFailedWrite = (state: PendingWritesState, entryId: string): boolean =>
  state.pending.some(
    (p) => p.entry.id === entryId && !mayBeAttemptedAgain(p.lastError),
  );

export const isQueuedBy = (
  item: Pick<PendingEntry, "userId">,
  userId: string | undefined,
): boolean => item.userId === undefined || item.userId === userId;

export const writeKey = ({ id, at }: { id: string; at?: string }): string =>
  at === undefined ? id : `${id}@${at}`;

export const isPendingWrite = (
  state: PendingWritesState,
  key: string | null,
): boolean =>
  key !== null &&
  state.pending.some(
    (p) => writeKey(p.entry) === key && p.nextAttemptAt !== null,
  );

export const unscheduledWrite = (
  state: PendingWritesState,
  key: string | null,
): PendingEntry | undefined =>
  key === null
    ? undefined
    : state.pending.find(
        (p) => writeKey(p.entry) === key && p.nextAttemptAt === null,
      );

export const PENDING_WRITE_IMMEDIATE_RETRY_DELAYS_MS = [300, 800];
const PENDING_WRITE_BACKGROUND_RETRY_DELAYS_MS = [2000, 5000, 15000];

export const nextAttemptDelayMs = (attempts: number): number | null =>
  PENDING_WRITE_BACKGROUND_RETRY_DELAYS_MS[attempts - 1] ?? null;

export const applyFlushedEntries = (
  game: GameView | undefined,
  setIndex: number,
  entries: GameView["sets"][number]["entries"],
): GameView | undefined => {
  if (!game?.sets[setIndex]) return game;
  const written = {
    ...game,
    sets: game.sets.with(
      setIndex,
      upsertEntries(game.sets[setIndex], entries).set,
    ),
  };
  const next = openMatchWithEntries(game, written, setIndex);
  return next === written ? written : withDerivedResults(next);
};

export const mergePendingEntries = (
  game: GameView | undefined,
  pending: readonly PendingEntry[],
  gameId: string,
): GameView | undefined => {
  if (!game) return game;

  const bySet = new Map<number, PendingEntry[]>();
  for (const item of pending) {
    if (item.gameId !== gameId) continue;
    const group = bySet.get(item.setIndex);
    if (group) group.push(item);
    else bySet.set(item.setIndex, [item]);
  }
  if (bySet.size === 0) return game;

  return {
    ...game,
    sets: game.sets.map((set, setIndex) => {
      const group = bySet.get(setIndex);
      if (!group) return set;

      const seen = new Map(set.entries.map((e) => [e.id, e]));
      const accepted = group
        .map(({ entry }) => entry)
        .filter((entry) => {
          const existing = seen.get(entry.id);
          if (existing && isSeqChanged(existing, entry)) return false;
          seen.set(entry.id, entry);
          return true;
        });

      return upsertEntries(set, accepted).set;
    }),
  };
};

const PENDING_WRITE_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

export const hasExpired = (item: PersistedPendingEntry, now: number): boolean =>
  !mayBeAttemptedAgain(item.lastError) &&
  !isRejectedCreation(item) &&
  item.firstFailedAt !== undefined &&
  now - item.firstFailedAt > PENDING_WRITE_EXPIRY_MS;
