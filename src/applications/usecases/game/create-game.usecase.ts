import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import type { IAuthenticationService } from "@/applications/services/auth/authentication.service.interface";
import type { IAuthorizationService } from "@/applications/services/auth/authorization.service.interface";
import { enrollTeam, type EnrollingTeam, type Game } from "@/entities/game";
import { PlayerRole } from "@/entities/player";
import { newObjectId } from "@/shared/object-id";

export interface ICreateGameInput {
  params: { teamId: string };
  data: {
    info: Game["info"];
    teams: { home: EnrollingTeam; away: EnrollingTeam };
  };
}

export interface ICreateGameOutput extends Game {}

export interface ICreateGameUseCase {
  execute(input: ICreateGameInput): Promise<ICreateGameOutput | undefined>;
}

export class CreateGameUseCase implements ICreateGameUseCase {
  constructor(
    private gameRepository: IGameRepository,
    private authenticationService: IAuthenticationService,
    private authorizationService: IAuthorizationService,
  ) {}

  async execute(
    input: ICreateGameInput,
  ): Promise<ICreateGameOutput | undefined> {
    const { params, data } = input;
    const user = await this.authenticationService.verifySession();

    await this.authorizationService.verifyTeamRole(
      params.teamId.toString(),
      user.id.toString(),
      PlayerRole.MEMBER,
    );

    const game = await this.gameRepository.create({
      result: null,
      teamId: params.teamId,
      info: data.info,
      teams: {
        home: enrollTeam(data.teams.home, newObjectId),
        away: enrollTeam(data.teams.away, newObjectId),
      },
      sets: [],
    });

    return game;
  }
}
