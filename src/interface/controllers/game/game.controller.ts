import type {
  IChangeMatchInfoInput,
  IChangeMatchInfoUseCase,
} from "@/applications/usecases/game/change-match-info.usecase";
import {
  type IChangeMatchResultInput,
  type IChangeMatchResultUseCase,
} from "@/applications/usecases/game/change-match-result.usecase";
import {
  type IChangeScoringInput,
  type IChangeScoringUseCase,
} from "@/applications/usecases/game/change-scoring.usecase";
import {
  type ICreateGameInput,
  type ICreateGameOutput,
  type ICreateGameUseCase,
} from "@/applications/usecases/game/create-game.usecase";
import {
  type IFindGameInput,
  type IFindGameOutput,
  type IFindGameUseCase,
} from "@/applications/usecases/game/find-game.usecase";
import type { Game } from "@/entities/game";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";

export const findGameController = async (
  input: IFindGameInput,
): Promise<IFindGameOutput | undefined> => {
  const useCase = container.get<IFindGameUseCase>(TYPES.FindGameUseCase);
  return await useCase.execute(input);
};

export const createGameController = async (
  input: ICreateGameInput,
): Promise<ICreateGameOutput | undefined> => {
  const useCase = container.get<ICreateGameUseCase>(TYPES.CreateGameUseCase);
  return await useCase.execute(input);
};

export const changeMatchInfoController = async (
  input: IChangeMatchInfoInput,
): Promise<Game> => {
  const useCase = container.get<IChangeMatchInfoUseCase>(
    TYPES.ChangeMatchInfoUseCase,
  );
  return await useCase.execute(input);
};

export const changeScoringController = async (
  input: IChangeScoringInput,
): Promise<Game> => {
  const useCase = container.get<IChangeScoringUseCase>(
    TYPES.ChangeScoringUseCase,
  );
  return await useCase.execute(input);
};

export const changeMatchResultController = async (
  input: IChangeMatchResultInput,
): Promise<Game> => {
  const useCase = container.get<IChangeMatchResultUseCase>(
    TYPES.ChangeMatchResultUseCase,
  );
  return await useCase.execute(input);
};
