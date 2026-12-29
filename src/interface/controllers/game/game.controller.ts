import type { IUpdateMatchInfoInput } from "@/applications/usecases/game/update-match-info.usecase";
import { type IChangeMatchResultInput } from "@/applications/usecases/game/change-match-result.usecase";
import { type IChangeFormatInput } from "@/applications/usecases/game/change-format.usecase";
import {
  type ICreateGameInput,
  type ICreateGameOutput,
} from "@/applications/usecases/game/create-game.usecase";
import {
  type IFindGameInput,
  type IFindGameOutput,
} from "@/applications/usecases/game/find-game.usecase";
import type { Game } from "@/entities/game";
import {
  makeChangeMatchResultUseCase,
  makeChangeFormatUseCase,
  makeCreateGameUseCase,
  makeFindGameUseCase,
  makeUpdateMatchInfoUseCase,
} from "@/infrastructure/di/usecases";

export const findGameController = async (
  input: IFindGameInput,
): Promise<IFindGameOutput | undefined> => {
  const useCase = makeFindGameUseCase();
  return await useCase.execute(input);
};

export const createGameController = async (
  input: ICreateGameInput,
): Promise<ICreateGameOutput | undefined> => {
  const useCase = makeCreateGameUseCase();
  return await useCase.execute(input);
};

export const updateMatchInfoController = async (
  input: IUpdateMatchInfoInput,
): Promise<Game> => {
  const useCase = makeUpdateMatchInfoUseCase();
  return await useCase.execute(input);
};

export const changeFormatController = async (
  input: IChangeFormatInput,
): Promise<Game> => {
  const useCase = makeChangeFormatUseCase();
  return await useCase.execute(input);
};

export const changeMatchResultController = async (
  input: IChangeMatchResultInput,
): Promise<Game> => {
  const useCase = makeChangeMatchResultUseCase();
  return await useCase.execute(input);
};
