import type { ITransferOwnershipInput } from "@/applications/usecases/player/transfer-ownership.usecase";
import type { Team } from "@/entities/team";
import { makeTransferOwnershipUseCase } from "@/infrastructure/di/usecases";

export const transferOwnershipController = async (
  input: ITransferOwnershipInput,
): Promise<Team> => {
  const useCase = makeTransferOwnershipUseCase();
  return await useCase.execute(input);
};
