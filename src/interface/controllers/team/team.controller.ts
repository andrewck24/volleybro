import type { ICreateTeamInput } from "@/applications/usecases/team/create-team.usecase";
import type { Team } from "@/entities/team";
import {
  makeCreateTeamUseCase,
  makeGetUserByIdUseCase,
} from "@/infrastructure/di/usecases";

export const createTeamController = async (
  input: Omit<ICreateTeamInput, "userName">,
): Promise<Team> => {
  const user = await makeGetUserByIdUseCase().execute({ userId: input.userId });
  if (!user.ok) throw user.error;
  return await makeCreateTeamUseCase().execute({
    ...input,
    userName: user.value.name,
  });
};
