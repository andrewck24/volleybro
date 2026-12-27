import type { ICancelInvitationInput } from "@/applications/usecases/player/cancel-invitation.usecase";
import type { ICreateInvitationInput } from "@/applications/usecases/player/create-invitation.usecase";
import type { IUpdateRoleInput } from "@/applications/usecases/player/update-role.usecase";
import type { Player } from "@/entities/player";
import {
  makeCancelInvitationUseCase,
  makeCreateInvitationUseCase,
  makeUpdateRoleUseCase,
} from "@/infrastructure/di/usecases";

export const createInvitationController = async (
  input: ICreateInvitationInput,
): Promise<Player> => {
  const useCase = makeCreateInvitationUseCase();
  return await useCase.execute(input);
};

export const updateRoleController = async (
  input: IUpdateRoleInput,
): Promise<Player> => {
  const useCase = makeUpdateRoleUseCase();
  return await useCase.execute(input);
};

export const cancelInvitationController = async (
  input: ICancelInvitationInput,
): Promise<Player> => {
  const useCase = makeCancelInvitationUseCase();
  return await useCase.execute(input);
};
