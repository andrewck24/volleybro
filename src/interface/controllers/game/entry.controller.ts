import {
  type IRecordEntriesInput,
  type IRecordEntriesOutput,
} from "@/applications/usecases/game/record-entries.usecase";
import { makeRecordEntriesUseCase } from "@/infrastructure/di/usecases";

export const recordEntriesController = async (
  input: IRecordEntriesInput,
): Promise<IRecordEntriesOutput> => {
  const useCase = makeRecordEntriesUseCase();
  return await useCase.execute(input);
};
