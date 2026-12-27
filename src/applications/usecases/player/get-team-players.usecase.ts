import type { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import type { IAuthorizationService } from "@/applications/services/auth/authorization.service.interface";
import { Player, PlayerRole } from "@/entities/player";

export interface IGetTeamPlayersInput {
  teamId: string;
  userId: string;
}

export interface IGetTeamPlayersUseCase {
  execute(input: IGetTeamPlayersInput): Promise<Player[]>;
}

export class GetTeamPlayersUseCase implements IGetTeamPlayersUseCase {
  constructor(
    private playerRepository: IPlayerRepository,
    private authorizationService: IAuthorizationService,
  ) {}

  async execute({ teamId, userId }: IGetTeamPlayersInput): Promise<Player[]> {
    await this.authorizationService.verifyTeamRole(
      teamId,
      userId,
      PlayerRole.MEMBER,
    );
    return this.playerRepository.findByTeamId(teamId);
  }
}
