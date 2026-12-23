import type { ITeamRepository } from "@/applications/repositories/team.repository.interface";
import type { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import { authorizeManagePlayer } from "@/applications/usecases/player/membership";
import { ConflictError, NotFoundError, PlayerReason } from "@/entities/errors";
import type { ITransactionRunner } from "@/applications/services/transaction/transaction-runner.interface";
import type { Player, PlayerRole } from "@/entities/player";
import { PlayerStatus } from "@/entities/player";
import { TYPES } from "@/infrastructure/di/types";
import { inject, injectable } from "inversify";

export interface IUpdateRoleInput {
  playerId: string;
  newRole: PlayerRole;
  userId: string;
}

export interface IUpdateRoleUseCase {
  execute(input: IUpdateRoleInput): Promise<Player>;
}

@injectable()
export class UpdateRoleUseCase implements IUpdateRoleUseCase {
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
    newRole,
    userId,
  }: IUpdateRoleInput): Promise<Player> {
    const player = await this.playerRepository.findById(playerId);
    if (!player) {
      throw new NotFoundError(
        PlayerReason.PLAYER_NOT_FOUND,
        "Player not found",
      );
    }

    if (!player.teamId)
      throw new NotFoundError(
        PlayerReason.PLAYER_NOT_FOUND,
        "Player has no team",
      );
    const teamId = player.teamId;
    return this.transactionRunner.run(async () => {
      await authorizeManagePlayer(
        this.playerRepository,
        this.teamRepository,
        teamId,
        player,
        userId,
      );

      if (player.status === PlayerStatus.NONE) {
        throw new ConflictError(
          PlayerReason.TARGET_NOT_LINKED,
          "An unlinked player has no role to change",
        );
      }

      const updatedPlayer = await this.playerRepository.updateRoleIf(
        playerId,
        player.role,
        newRole,
      );

      if (!updatedPlayer) {
        throw new ConflictError(
          PlayerReason.TARGET_ROLE_CHANGED,
          "Player role changed; please try again",
        );
      }

      return updatedPlayer;
    });
  }
}
