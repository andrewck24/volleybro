import type { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import type { ITeamRepository } from "@/applications/repositories/team.repository.interface";
import { validateLineupPlayers } from "@/entities/game";
import type { Lineup } from "@/entities/team";
import { TYPES } from "@/infrastructure/di/types";
import { inject, injectable } from "inversify";

export interface IUpdateTeamLineupsUseCase {
  execute(teamId: string, lineups: Lineup[]): Promise<Lineup[]>;
}

@injectable()
export class UpdateTeamLineupsUseCase implements IUpdateTeamLineupsUseCase {
  constructor(
    @inject(TYPES.TeamRepository)
    private teamRepository: ITeamRepository,
    @inject(TYPES.PlayerRepository)
    private playerRepository: IPlayerRepository,
  ) {}

  async execute(teamId: string, lineups: Lineup[]): Promise<Lineup[]> {
    const roster = await this.playerRepository.findByTeamId(teamId);
    for (const lineup of lineups) {
      validateLineupPlayers(lineup, roster);
    }
    return this.teamRepository.updateLineups(teamId, lineups);
  }
}
