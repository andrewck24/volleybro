import { lineupAtEntry } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import type { ReduxStatus } from "@/lib/features/game/types";

export const useLineup = (
  gameId: string,
  setIndex: number,
  status: ReduxStatus,
) => {
  const { entryIndex, isServing, isSetInProgress } = status;
  const { game } = useGame(gameId);

  if (!isSetInProgress || !game) return { starting: [], liberos: [] };

  const set = game.sets[setIndex];
  if (!set) return { starting: [], liberos: [] };

  const { players } = game.teams.home;
  const toView = ({
    gamePlayerId,
    position,
    sub,
  }: ReturnType<typeof lineupAtEntry>["starting"][number]) => {
    const substitute = players.find((p) => p.id === sub?.gamePlayerId);
    return {
      ...players.find((p) => p.id === gamePlayerId),
      position,
      sub: {
        id: substitute?.id ?? null,
        number: substitute?.number,
        entryIndex: sub?.entryIndex,
      },
    };
  };

  const { starting, liberos } = lineupAtEntry(set, entryIndex, isServing);

  return { starting: starting.map(toView), liberos: liberos.map(toView) };
};
