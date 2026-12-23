import type { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import type { ITeamRepository } from "@/applications/repositories/team.repository.interface";
import type { ITransactionRunner } from "@/applications/services/transaction/transaction-runner.interface";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  CommonReason,
  PlayerReason,
} from "@/entities/errors";
import { isTeamMember, PlayerStatus } from "@/entities/player";
import { TYPES } from "@/infrastructure/di/types";
import { inject, injectable } from "inversify";

const OWNER_CANNOT_LEAVE_DETAIL = "Team owner cannot leave the team";

export interface ILeaveTeamInput {
  playerId: string;
  userId: string;
}

export interface ILeaveTeamUseCase {
  execute(input: ILeaveTeamInput): Promise<{ success: boolean }>;
}

@injectable()
export class LeaveTeamUseCase implements ILeaveTeamUseCase {
  constructor(
    @inject(TYPES.PlayerRepository)
    private playerRepository: IPlayerRepository,
    @inject(TYPES.TeamRepository)
    private teamRepository: ITeamRepository,
    @inject(TYPES.TransactionRunner)
    private transactionRunner: ITransactionRunner,
  ) {}

  async execute({
    playerId,
    userId,
  }: ILeaveTeamInput): Promise<{ success: boolean }> {
    const player = await this.playerRepository.findById(playerId);
    if (!player) {
      throw new NotFoundError(
        PlayerReason.PLAYER_NOT_FOUND,
        "Player not found",
      );
    }

    if (!isTeamMember(player) || player.userId !== userId) {
      throw new AuthorizationError(
        PlayerReason.NOT_PLAYER_OWNER,
        "You cannot leave a player that does not belong to you",
      );
    }

    if (!player.teamId)
      throw new NotFoundError(
        PlayerReason.PLAYER_NOT_FOUND,
        "Player has no team",
      );
    const teamId = player.teamId;
    const team = await this.teamRepository.findById(teamId);
    if (!team)
      throw new NotFoundError(
        CommonReason.RESOURCE_NOT_FOUND,
        "Team not found",
      );
    if (team.ownerPlayerId === player.id) {
      throw new AuthorizationError(
        PlayerReason.OWNER_CANNOT_LEAVE,
        OWNER_CANNOT_LEAVE_DETAIL,
      );
    }

    await this.transactionRunner.run(async () => {
      const canRemove = await this.teamRepository.removeNonOwnerFromLineups(
        teamId,
        playerId,
      );
      if (!canRemove) {
        throw new AuthorizationError(
          PlayerReason.OWNER_CANNOT_LEAVE,
          OWNER_CANNOT_LEAVE_DETAIL,
        );
      }

      const updated = await this.playerRepository.updateIf(
        playerId,
        { status: PlayerStatus.JOINED, userId },
        {
          status: PlayerStatus.NONE,
          userId: undefined,
          email: undefined,
          role: undefined,
        },
      );
      if (!updated) {
        throw new ConflictError(
          PlayerReason.MEMBERSHIP_CHANGED,
          "The player's membership changed before leaving",
        );
      }
    });

    return { success: true };
  }
}
