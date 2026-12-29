import type { ITeamRepository } from "@/applications/repositories/team.repository.interface";
import type { Team } from "@/entities/team";

export interface IUpdateTeamUseCase {
  execute(teamId: string, updates: Partial<Team>): Promise<Team>;
}

export class UpdateTeamUseCase implements IUpdateTeamUseCase {
  constructor(private teamRepository: ITeamRepository) {}

  async execute(teamId: string, updates: Partial<Team>): Promise<Team> {
    return this.teamRepository.update(teamId, updates);
  }
}
