import type { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  PlayerReason,
} from "@/entities/errors";
import { Player, PlayerStatus } from "@/entities/player";
import { TYPES } from "@/infrastructure/di/types";
import { inject, injectable } from "inversify";

export interface IAcceptInvitationInput {
  playerId: string;
  userId: string;
}

export interface IAcceptInvitationUseCase {
  execute(input: IAcceptInvitationInput): Promise<Player>;
}

@injectable()
export class AcceptInvitationUseCase implements IAcceptInvitationUseCase {
  constructor(
    @inject(TYPES.PlayerRepository)
    private playerRepository: IPlayerRepository,
  ) {}

  async execute({ playerId, userId }: IAcceptInvitationInput): Promise<Player> {
    const player = await this.playerRepository.findById(playerId);

    if (!player) {
      throw new NotFoundError(
        PlayerReason.PLAYER_NOT_FOUND,
        "Player not found",
      );
    }

    if (player.status === PlayerStatus.JOINED) {
      throw new ConflictError(
        PlayerReason.ALREADY_MEMBER,
        "Player is already a member of this team",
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

    const joined = await this.playerRepository.updateIf(
      playerId,
      { status: PlayerStatus.INVITED, userId },
      { status: PlayerStatus.JOINED, email: undefined },
    );

    if (!joined) {
      throw new ConflictError(
        PlayerReason.NOT_INVITED,
        "The invitation is no longer pending",
      );
    }

    return player;
  }
}
