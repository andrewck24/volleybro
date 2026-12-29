import type { Team } from "@/entities/team";
import { makeUpdateTeamUseCase } from "@/infrastructure/di/usecases";

export const updateTeamController = async (
  teamId: string,
  updates: Partial<Team>,
): Promise<Team> => {
  const useCase = makeUpdateTeamUseCase();
  return await useCase.execute(teamId, updates);
};
