import type { ICreateTeamInput } from "@/applications/usecases/team/create-team.usecase";
import type { Team } from "@/entities/team";
import { makeCreateTeamUseCase } from "@/infrastructure/di/usecases";

export const createTeamController = async (
  input: ICreateTeamInput,
): Promise<Team> => {
  const useCase = makeCreateTeamUseCase();
  return await useCase.execute(input);
};
