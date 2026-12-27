import type { IGetTeamInput } from "@/applications/usecases/team/get-team.usecase";
import type { Team } from "@/entities/team";
import { makeGetTeamUseCase } from "@/infrastructure/di/usecases";

export const getTeamController = async (
  input: IGetTeamInput,
): Promise<Team | null> => {
  const useCase = makeGetTeamUseCase();
  return await useCase.execute(input);
};
