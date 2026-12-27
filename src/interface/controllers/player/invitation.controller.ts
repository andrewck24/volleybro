import type { IAcceptInvitationInput } from "@/applications/usecases/player/accept-invitation.usecase";
import type { ILeaveTeamInput } from "@/applications/usecases/player/leave-team.usecase";
import type { IRejectInvitationInput } from "@/applications/usecases/player/reject-invitation.usecase";
import {
  makeAcceptInvitationUseCase,
  makeLeaveTeamUseCase,
  makeRejectInvitationUseCase,
} from "@/infrastructure/di/usecases";

export const acceptInvitationController = async (
  input: IAcceptInvitationInput,
): Promise<void> => {
  const useCase = makeAcceptInvitationUseCase();
  await useCase.execute(input);
};

export const rejectInvitationController = async (
  input: IRejectInvitationInput,
): Promise<void> => {
  const useCase = makeRejectInvitationUseCase();
  return await useCase.execute(input);
};

export const leaveTeamController = async (
  input: ILeaveTeamInput,
): Promise<{ success: boolean }> => {
  const useCase = makeLeaveTeamUseCase();
  return await useCase.execute(input);
};
