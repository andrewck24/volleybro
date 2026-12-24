import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import type { IAuthenticationService } from "@/applications/services/auth/authentication.service.interface";
import type { IAuthorizationService } from "@/applications/services/auth/authorization.service.interface";
import { NotFoundError, GameReason } from "@/entities/errors";
import type { Game } from "@/entities/game";
import type { MatchResultCommand } from "@/entities/result-command";
import { PlayerRole } from "@/entities/player";
import { TYPES } from "@/infrastructure/di/types";
import { inject, injectable } from "inversify";

export interface IChangeMatchResultInput {
  params: { gameId: string };
  data: MatchResultCommand;
}

export interface IChangeMatchResultUseCase {
  execute(input: IChangeMatchResultInput): Promise<Game>;
}

@injectable()
export class ChangeMatchResultUseCase implements IChangeMatchResultUseCase {
  constructor(
    @inject(TYPES.GameRepository) private gameRepository: IGameRepository,
    @inject(TYPES.AuthenticationService)
    private authenticationService: IAuthenticationService,
    @inject(TYPES.AuthorizationService)
    private authorizationService: IAuthorizationService,
  ) {}

  async execute({ params, data }: IChangeMatchResultInput): Promise<Game> {
    const user = await this.authenticationService.verifySession();

    const game = await this.gameRepository.findById(params.gameId);
    if (!game)
      throw new NotFoundError(GameReason.GAME_NOT_FOUND, "Game not found");

    await this.authorizationService.verifyTeamRole(
      game.teamId.toString(),
      user.id.toString(),
      PlayerRole.MEMBER,
    );

    return this.gameRepository.changeMatchResult(params.gameId, data);
  }
}
