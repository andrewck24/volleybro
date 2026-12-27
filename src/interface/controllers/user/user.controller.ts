import type { Result } from "@/applications/types/result";
import type { IGetUserByIdInput } from "@/applications/usecases/user/get-user-by-id.usecase";
import type {
  ISearchUserInput,
  ISearchUserOutput,
} from "@/applications/usecases/user/search-user.usecase";
import type { User } from "@/entities/user";
import {
  makeGetUserByIdUseCase,
  makeSearchUserUseCase,
} from "@/infrastructure/di/usecases";

export const searchUserController = async (
  input: ISearchUserInput,
): Promise<Result<ISearchUserOutput>> => {
  const useCase = makeSearchUserUseCase();
  return useCase.execute(input);
};

export const getUserByIdController = async (
  input: IGetUserByIdInput,
): Promise<Result<User>> => {
  const useCase = makeGetUserByIdUseCase();
  return useCase.execute(input);
};
