import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import type { IAuthenticationService } from "@/applications/services/auth/authentication.service.interface";
import type { IAuthorizationService } from "@/applications/services/auth/authorization.service.interface";
import { NotFoundError, GameReason } from "@/entities/errors";
import {
  type Game,
  type Set,
  type SetLineup,
  type CurrentLineups,
  upsertEntries,
  validateSetLineupPlayers,
  type NewSetConfirmation,
} from "@/entities/game";
import { PlayerRole } from "@/entities/player";

export interface ICreateSetInput {
  params: { gameId: string; setIndex: number };
  data: {
    lineup: SetLineup;
    options: Set["options"];
    targetScore: number;
    confirmed?: NewSetConfirmation;
  };
}

export interface ICreateSetOutput extends Game {}

export interface ICreateSetUseCase {
  execute(input: ICreateSetInput): Promise<ICreateSetOutput | undefined>;
}

export class CreateSetUseCase implements ICreateSetUseCase {
  constructor(
    private gameRepository: IGameRepository,
    private authenticationService: IAuthenticationService,
    private authorizationService: IAuthorizationService,
  ) {}

  async execute(input: ICreateSetInput): Promise<ICreateSetOutput | undefined> {
    const { params, data } = input;
    const user = await this.authenticationService.verifySession();

    const game = await this.gameRepository.findById(params.gameId);
    if (!game)
      throw new NotFoundError(GameReason.GAME_NOT_FOUND, "Game not found");

    await this.authorizationService.verifyTeamRole(
      game.teamId.toString(),
      user.id.toString(),
      PlayerRole.MEMBER,
    );

    validateSetLineupPlayers(data.lineup, game.teams.home.players ?? []);

    const startingLineups = { home: data.lineup };
    const { lineups } = upsertEntries({ startingLineups, entries: [] }, [])
      .set as { lineups: CurrentLineups };
    return this.gameRepository.addSet(
      params,
      {
        result: null,
        targetScore: data.targetScore,
        startingLineups,
        lineups,
        options: data.options,
        entries: [],
      },
      {
        clearTeamLineup: params.setIndex === 0,
        confirmed: data.confirmed,
      },
    );
  }
}
