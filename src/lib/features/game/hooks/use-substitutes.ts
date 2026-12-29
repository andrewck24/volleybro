import { substituteIdsAtEntry } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import type { ReduxEntryDraft } from "@/lib/features/game/types";

export const useSubstitutes = (
  gameId: string,
  state: { setIndex: number; entryIndex: number; entryDraft: ReduxEntryDraft },
) => {
  const { game } = useGame(gameId);
  const { setIndex, entryIndex, entryDraft } = state;

  if (!game) return [];

  const { players } = game.teams.home;

  return substituteIdsAtEntry(
    game.sets[setIndex]!,
    entryIndex,
    entryDraft.home.player?.id,
  )
    .map((id) => players.find((p) => p.id === id))
    .filter((s): s is NonNullable<typeof s> => s != null);
};
