import type { Lineup } from "@/entities/team";
import { makeUpdateTeamLineupsUseCase } from "@/infrastructure/di/usecases";

export const updateTeamLineupsController = async (
  teamId: string,
  lineups: Lineup[],
): Promise<Lineup[]> => {
  const useCase = makeUpdateTeamLineupsUseCase();
  return await useCase.execute(teamId, lineups);
};
