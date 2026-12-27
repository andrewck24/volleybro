import { type IChangeSetResultInput } from "@/applications/usecases/game/change-set-result.usecase";
import { type IChangeTargetScoreInput } from "@/applications/usecases/game/change-target-score.usecase";
import {
  type ICreateSetInput,
  type ICreateSetOutput,
} from "@/applications/usecases/game/create-set.usecase";
import {
  type IUpdateSetInput,
  type IUpdateSetOutput,
} from "@/applications/usecases/game/update-set.usecase";
import type { Game } from "@/entities/game";
import {
  makeChangeSetResultUseCase,
  makeChangeTargetScoreUseCase,
  makeCreateSetUseCase,
  makeUpdateSetUseCase,
} from "@/infrastructure/di/usecases";

export const createSetController = async (
  input: ICreateSetInput,
): Promise<ICreateSetOutput | undefined> => {
  const useCase = makeCreateSetUseCase();
  return await useCase.execute(input);
};

export const updateSetController = async (
  input: IUpdateSetInput,
): Promise<IUpdateSetOutput | undefined> => {
  const useCase = makeUpdateSetUseCase();
  return await useCase.execute(input);
};

export const changeTargetScoreController = async (
  input: IChangeTargetScoreInput,
): Promise<Game> => {
  const useCase = makeChangeTargetScoreUseCase();
  return await useCase.execute(input);
};

export const changeSetResultController = async (
  input: IChangeSetResultInput,
): Promise<Game> => {
  const useCase = makeChangeSetResultUseCase();
  return await useCase.execute(input);
};
