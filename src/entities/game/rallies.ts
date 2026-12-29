import {
  EntryType,
  type DerivableEntry,
  type DerivableRally,
  type TeamSide,
} from "./types";

export const isRally = (
  entry: DerivableEntry | undefined,
): entry is DerivableEntry & DerivableRally =>
  entry?.type === EntryType.RALLY &&
  entry.home !== undefined &&
  entry.away !== undefined &&
  entry.win !== undefined;

export function getPreviousRally(
  entries: readonly DerivableEntry[] | undefined,
  entryIndex: number,
): DerivableRally | null {
  if (!entries || entryIndex <= 0) return null;

  for (let i = entryIndex - 1; i >= 0; i--) {
    const entry = entries[i];
    if (isRally(entry))
      return { win: entry.win, home: entry.home, away: entry.away };
  }

  return null;
}

export function isHomeServingAtEntry(
  set:
    | {
        options: { serve: TeamSide };
        entries?: readonly DerivableEntry[];
      }
    | undefined,
  entryIndex: number,
): boolean {
  const previousRally = getPreviousRally(set?.entries, entryIndex);
  if (previousRally) return previousRally.win;
  return set ? set.options.serve === "home" : true;
}
