import type { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import type { IAuthorizationService } from "@/applications/services/auth/authorization.service.interface";
import { ConflictError, NotFoundError, PlayerReason } from "@/entities/errors";
import type { Player } from "@/entities/player";
import { PlayerStatus } from "@/entities/player";
import { TYPES } from "@/infrastructure/di/types";
import { inject, injectable } from "inversify";

export interface ICancelInvitationInput {
  playerId: string;
  userId: string;
}

export interface ICancelInvitationUseCase {
  execute(input: ICancelInvitationInput): Promise<Player>;
}

@injectable()
export class CancelInvitationUseCase implements ICancelInvitationUseCase {
  constructor(
    @inject(TYPES.PlayerRepository)
    private playerRepository: IPlayerRepository,
    @inject(TYPES.AuthorizationService)
    private authService: IAuthorizationService,
  ) {}

  async execute({ playerId, userId }: ICancelInvitationInput): Promise<Player> {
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
    await this.authService.verifyIsTeamAdmin(player.teamId, userId);

    if (player.status !== PlayerStatus.INVITED) {
      throw new NotFoundError(
        PlayerReason.NOT_INVITED,
        "Player does not have a pending invitation",
      );
    }

    const invitee =
      player.email !== undefined
        ? { email: player.email }
        : { userId: player.userId };
    const updated = await this.playerRepository.updateIf(
      playerId,
      { status: PlayerStatus.INVITED, ...invitee },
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

    return updated;
  }
}
