import {
  EntryType,
  deriveSetPhase,
  deriveResultChanges,
  openMatchWithEntries,
  upsertEntries,
  type EntryIdentity,
  type SetPhase,
} from "@/entities/game";
import type { GameView, RallyView } from "@/lib/features/game/types";

const asEntry = (entryDraft: RallyView & EntryIdentity) =>
  ({ type: EntryType.RALLY, ...entryDraft }) as const;

export const deriveEntryPhase = (
  game: GameView,
  setIndex: number,
  entryIndex: number,
  entryDraft: RallyView & EntryIdentity,
): SetPhase =>
  deriveSetPhase(
    upsertEntries(game.sets[setIndex]!, [asEntry(entryDraft)]).set,
    entryIndex + 1,
  );

export const applyEntry = (
  game: GameView,
  setIndex: number,
  entryDraft: RallyView & EntryIdentity,
): GameView => {
  const written = upsertEntries(game.sets[setIndex]!, [
    asEntry(entryDraft),
  ]).set;
  const next = openMatchWithEntries(
    game,
    { ...game, sets: game.sets.with(setIndex, written) },
    setIndex,
  );
  const unsaved = deriveResultChanges(next, setIndex);
  if (!unsaved) return next;

  const { results } = unsaved;
  return {
    ...next,
    sets: next.sets.map((set, i) => ({ ...set, result: results.sets[i]! })),
    result: results.result,
  };
};
