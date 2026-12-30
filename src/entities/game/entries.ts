import { ValidationError, CommonReason, GameReason } from "@/entities/errors";
import { isAllowedRally, isRally, scoreAt, winnerOf } from "./rallies";
import { deriveSetPhase, type JudgedSet } from "./results";
import { replayLineups, type LineupEntry } from "./lineups";
import {
  EntryType,
  type Entry,
  type EntryContent,
  type EntryIdentity,
  type EntryWrite,
  type DerivableEntry,
  type SetLineups,
  type SubmittedEntry,
} from "./types";

export function isSeqChanged(
  existing: EntryIdentity,
  incoming: EntryIdentity,
): boolean {
  return existing.seq !== incoming.seq;
}

function assertEntrySequenceUnchanged(
  existing: EntryIdentity,
  incoming: EntryIdentity,
) {
  if (isSeqChanged(existing, incoming))
    throw new ValidationError(
      GameReason.ENTRY_SEQ_CHANGED,
      "An entry's seq is fixed once it is created",
    );
}

function allowedContent(entry: SubmittedEntry): EntryContent {
  if (entry.type !== EntryType.RALLY) return entry;
  const { type, id, seq, ...sides } = entry;
  if (!isAllowedRally(sides))
    throw new ValidationError(
      GameReason.RALLY_NOT_ALLOWED,
      "The actions of the two sides cannot make up one rally",
    );
  return { type, id, seq, ...sides };
}

function assertEntryTypeUnchanged(existing: Entry, incoming: EntryContent) {
  if (existing.type !== incoming.type)
    throw new ValidationError(
      GameReason.ENTRY_TYPE_CHANGED,
      "An entry's type is fixed once it is created",
    );
}

type FinishableSet = Omit<JudgedSet, "entries"> & {
  entries: readonly IdentifiedEntry[];
};

export const isWinnerCorrectable = (
  set: FinishableSet,
  entryId: string,
): boolean =>
  set.entries.findLast(isRally)?.id === entryId &&
  !deriveSetPhase(set, set.entries.length).isSetInProgress;

const isWinnerChanged = (
  existing: DerivableEntry,
  incoming: DerivableEntry,
): boolean =>
  existing.type === EntryType.RALLY &&
  incoming.type === EntryType.RALLY &&
  winnerOf(existing) !== winnerOf(incoming);

type IdentifiedEntry = DerivableEntry & Pick<EntryIdentity, "id">;

export const changesKnownWinner = (
  known: readonly IdentifiedEntry[],
  written: readonly IdentifiedEntry[],
): boolean => {
  const knownById = new Map(known.map((entry) => [entry.id, entry]));
  return written.some((entry) => {
    const existing = knownById.get(entry.id);
    return existing !== undefined && isWinnerChanged(existing, entry);
  });
};

function assertWinnerChangeAllowed(
  set: FinishableSet,
  existing: Entry,
  incoming: EntryContent,
) {
  if (
    isWinnerChanged(existing, incoming) &&
    !isWinnerCorrectable(set, existing.id)
  )
    throw new ValidationError(
      GameReason.ENTRY_WINNER_CHANGED,
      "Only the last rally of a finished set can change its winner",
    );
}

function mergeEntries<T extends EntryIdentity>(
  entries: readonly T[],
  incoming: readonly T[],
): T[] {
  const next = entries.slice();

  for (const entry of incoming) {
    const at = next.findIndex((e) => e.id === entry.id);
    const existing = next[at];
    if (!existing) next.push(entry);
    else {
      assertEntrySequenceUnchanged(existing, entry);
      next[at] = entry;
    }
  }

  return next.sort((a, b) => a.seq - b.seq);
}
type WritableEntry = EntryIdentity & LineupEntry & DerivableEntry;

type WritableSet = {
  startingLineups: SetLineups;
  entries: readonly WritableEntry[];
};

export type InvalidEntryWrite = {
  substitutionId: string;
  scoreBefore: { home: number; away: number };
};

export function upsertEntries<S extends WritableSet>(
  set: S,
  entries: readonly S["entries"][number][],
):
  | { set: S & { entries: S["entries"][number][] } }
  | {
      invalid: InvalidEntryWrite;
      set: S & { entries: S["entries"][number][] };
    } {
  const merged = mergeEntries(set.entries, entries);
  const { firstInvalid } = replayLineups(set.startingLineups, merged);
  if (firstInvalid) {
    const scoreBefore = scoreAt(merged, merged.indexOf(firstInvalid));
    return {
      invalid: { substitutionId: firstInvalid.id, scoreBefore },
      set: { ...set, entries: merged },
    };
  }
  return { set: { ...set, entries: merged } };
}

type EntryUpsertStep =
  | { id: string; created: Entry }
  | { id: string; edited: Entry };

export function planEntryUpserts<
  S extends Omit<JudgedSet, "entries"> & {
    startingLineups: SetLineups;
    entries: readonly Entry[];
  },
>(
  set: S,
  writes: readonly EntryWrite[],
  operator: string,
):
  | {
      set: S & { entries: Entry[] };
      steps: EntryUpsertStep[];
    }
  | {
      invalid: InvalidEntryWrite;
      set: S & { entries: Entry[] };
    } {
  if (
    writes.some(
      ({ entry }) =>
        typeof entry.id !== "string" || typeof entry.seq !== "number",
    )
  )
    throw new ValidationError(
      CommonReason.INVALID_INPUT,
      "An entry must carry an id and a seq to be written",
    );

  const stored = new Map<string, Entry>(set.entries.map((e) => [e.id, e]));
  const steps = writes.flatMap(
    ({ entry: submitted, at }): EntryUpsertStep[] => {
      const entry = allowedContent(submitted);
      const existing = stored.get(entry.id);
      if (!existing) {
        const created: Entry = {
          ...entry,
          recordedBy: operator,
          recordedAt: at,
        };
        stored.set(entry.id, created);
        return [{ id: entry.id, created }];
      }

      assertEntrySequenceUnchanged(existing, entry);
      assertEntryTypeUnchanged(existing, entry);

      if (existing.recordedAt?.getTime() === at.getTime()) return [];

      assertWinnerChangeAllowed(
        { ...set, entries: [...stored.values()].sort((a, b) => a.seq - b.seq) },
        existing,
        entry,
      );

      const edited: Entry = {
        ...entry,
        recordedBy: existing.recordedBy,
        recordedAt: existing.recordedAt,
        editedBy: operator,
        editedAt: at,
      };
      stored.set(entry.id, edited);
      return [{ id: entry.id, edited }];
    },
  );

  const written = steps.map((s) => ("created" in s ? s.created : s.edited));
  const result = upsertEntries(set, written);
  return "invalid" in result ? result : { set: result.set, steps };
}
