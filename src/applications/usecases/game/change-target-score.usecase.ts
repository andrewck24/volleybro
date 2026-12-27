import type {
  EntryRef,
  IGameRepository,
  SettingChange,
} from "@/applications/repositories/game.repository.interface";
import type { IAuthenticationService } from "@/applications/services/auth/authentication.service.interface";
import type { IAuthorizationService } from "@/applications/services/auth/authorization.service.interface";
import { NotFoundError, GameReason } from "@/entities/errors";
import type { Game } from "@/entities/game";
import { PlayerRole } from "@/entities/player";

export interface IChangeTargetScoreInput {
  params: EntryRef;
  data: SettingChange<number>;
}

export interface IChangeTargetScoreUseCase {
  execute(input: IChangeTargetScoreInput): Promise<Game>;
}

export class ChangeTargetScoreUseCase implements IChangeTargetScoreUseCase {
  constructor(
    private gameRepository: IGameRepository,
    private authenticationService: IAuthenticationService,
    private authorizationService: IAuthorizationService,
  ) {}

  async execute({ params, data }: IChangeTargetScoreInput): Promise<Game> {
    const user = await this.authenticationService.verifySession();

    const game = await this.gameRepository.findById(params.gameId);
    if (!game)
      throw new NotFoundError(GameReason.GAME_NOT_FOUND, "Game not found");

    await this.authorizationService.verifyTeamRole(
      game.teamId.toString(),
      user.id.toString(),
      PlayerRole.MEMBER,
    );

    return this.gameRepository.changeTargetScore(params, data);
  }
}
