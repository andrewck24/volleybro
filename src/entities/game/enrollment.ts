import { ValidationError, GameReason } from "@/entities/errors";
import type { Lineup, LineupPlayer } from "@/entities/team";
import type { GamePlayer, GameTeam, SetLineupPlayer } from "./types";

export type EnrollingTeam = Omit<GameTeam, "players" | "lineup"> & {
  players?: Omit<GamePlayer, "id">[];
  lineup?: Lineup;
};

export function enrollTeam(
  { players, lineup, ...team }: EnrollingTeam,
  newId: () => string,
): GameTeam {
  const enrolled = players?.map((player) => ({ ...player, id: newId() }));
  const gamePlayerIds = new Map(
    enrolled?.map(({ id, playerId }) => [playerId, id]),
  );

  const toSetPlayer = ({ id, position }: LineupPlayer): SetLineupPlayer => {
    const gamePlayerId = id === null ? null : gamePlayerIds.get(id);
    if (gamePlayerId === undefined)
      throw new ValidationError(
        GameReason.STALE_LINEUP,
        "Lineup references a player who is not enrolled in the match",
      );
    return { gamePlayerId, ...(position !== undefined && { position }) };
  };

  return {
    ...team,
    ...(enrolled && { players: enrolled }),
    ...(lineup && {
      lineup: {
        options: lineup.options,
        starting: lineup.starting.map(toSetPlayer),
        liberos: lineup.liberos.map(toSetPlayer),
        substitutes: lineup.substitutes.map(toSetPlayer),
      },
    }),
  };
}
