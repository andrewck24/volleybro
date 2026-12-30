import {
  EntryType,
  type Entry,
  type EntryIdentity,
  type EntryRecord,
  type Rally,
  type SubmittedEntry,
} from "@/entities/game";
import type { EntryView } from "@/lib/features/game/types";

type RallyEntry = { type: EntryType.RALLY } & EntryIdentity & Rally;
export type EntryContent =
  | RallyEntry
  | Exclude<SubmittedEntry, { type: EntryType.RALLY }>;
type SubstitutionEntry = Extract<
  EntryContent,
  { type: EntryType.SUBSTITUTION }
>;

export function toEntryView(entry: Entry): EntryView {
  return JSON.parse(JSON.stringify(entry)) as EntryView;
}

export const FIXTURE_RECORDER_ID = "64b0000000000000000000a1";

const recorded: EntryRecord = {
  recordedBy: FIXTURE_RECORDER_ID,
  recordedAt: new Date("2026-01-01T10:00:00.000Z"),
};

type Overrides<T> = Partial<T> & Partial<EntryRecord>;

export function createRecordedRally(
  overrides: Partial<EntryIdentity & EntryRecord> &
    (Rally | { home?: never; away?: never }) = {},
): Entry & RallyEntry {
  return {
    type: EntryType.RALLY,
    id: "entry-1",
    seq: 0,
    ...(!overrides.home &&
      !overrides.away && {
        away: { action: "attack-fault" },
      }),
    ...recorded,
    ...overrides,
  } as Entry & RallyEntry;
}

export function createRecordedSubstitution(
  overrides: Overrides<SubstitutionEntry> = {},
): Entry & SubstitutionEntry {
  return {
    type: EntryType.SUBSTITUTION,
    id: "entry-sub-1",
    seq: 1,
    team: "home",
    players: {
      in: "64b0000000000000000000a2",
      out: "64b0000000000000000000a3",
    },
    ...recorded,
    ...overrides,
  };
}

export function contentOf({
  recordedBy: _recordedBy,
  recordedAt: _recordedAt,
  editedBy: _editedBy,
  editedAt: _editedAt,
  ...content
}: Entry & RallyEntry) {
  return content;
}
