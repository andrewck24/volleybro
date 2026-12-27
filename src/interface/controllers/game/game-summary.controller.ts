import {
  type IFindGameSummariesInput,
  type IFindGameSummariesOutput,
} from "@/applications/usecases/game/find-game-summaries.usecase";
import { makeFindGameSummariesUseCase } from "@/infrastructure/di/usecases";

export const findGameSummariesController = async (
  input: IFindGameSummariesInput,
): Promise<IFindGameSummariesOutput | undefined> => {
  const useCase = makeFindGameSummariesUseCase();
  return await useCase.execute(input);
};
