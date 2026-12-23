import { PlayerRole, PlayerStatus } from "@/entities/player";
import { Position } from "@/entities/team";
import { PlayerModel } from "@/infrastructure/db/mongoose/schemas/player";
import { Team as TeamModel } from "@/infrastructure/db/mongoose/schemas/team";
import { oid } from "./seed";

export const createMembership = async (targetRole = PlayerRole.MEMBER) => {
  const teamId = oid();
  const playerId = oid();
  const playerUserId = oid();
  const ownerPlayerId = oid();
  const ownerUserId = oid();

  await TeamModel.create({
    _id: teamId,
    name: "Transaction Membership",
    ownerPlayerId,
    lineups: [
      {
        starting: [{ playerId, position: Position.OH }],
        liberos: [],
        substitutes: [],
      },
    ],
  });
  await PlayerModel.create([
    {
      _id: playerId,
      name: "Target",
      status: PlayerStatus.JOINED,
      teamId,
      userId: playerUserId,
      role: targetRole,
    },
    {
      _id: ownerPlayerId,
      name: "Owner",
      status: PlayerStatus.JOINED,
      teamId,
      userId: ownerUserId,
      role: PlayerRole.ADMIN,
    },
  ]);

  return { teamId, playerId, playerUserId, ownerPlayerId, ownerUserId };
};
