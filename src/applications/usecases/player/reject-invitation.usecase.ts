import type { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  PlayerReason,
} from "@/entities/errors";
import { PlayerStatus } from "@/entities/player";
import { TYPES } from "@/infrastructure/di/types";
import { inject, injectable } from "inversify";

export interface IRejectInvitationInput {
  playerId: string;
  userId: string;
}

export interface IRejectInvitationUseCase {
  execute(input: IRejectInvitationInput): Promise<void>;
}

@injectable()
export class RejectInvitationUseCase implements IRejectInvitationUseCase {
  constructor(
    @inject(TYPES.PlayerRepository)
    private playerRepository: IPlayerRepository,
  ) {}

  async execute({ playerId, userId }: IRejectInvitationInput): Promise<void> {
    const player = await this.playerRepository.findById(playerId);

    if (!player) {
      throw new NotFoundError(
        PlayerReason.PLAYER_NOT_FOUND,
        "Player not found",
      );
    }

    if (player.status !== PlayerStatus.INVITED) {
      throw new NotFoundError(
        PlayerReason.NOT_INVITED,
        "No pending invitation found for this player",
      );
    }

    if (player.userId !== userId) {
      throw new AuthorizationError(
        PlayerReason.NOT_RECIPIENT,
        "You are not the invited recipient",
      );
    }

    const updated = await this.playerRepository.updateIf(
      playerId,
      { status: PlayerStatus.INVITED, userId },
      {
        status: PlayerStatus.NONE,
        email: undefined,
        userId: undefined,
        role: undefined,
      },
    );

    if (!updated) {
      throw new ConflictError(
        PlayerReason.NOT_INVITED,
        "The invitation is no longer pending",
      );
    }
  }
}
