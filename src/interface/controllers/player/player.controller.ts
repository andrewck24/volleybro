import type { ICreatePlayerInput } from "@/applications/usecases/player/create-player.usecase";
import type { IGetPlayerInput } from "@/applications/usecases/player/get-player.usecase";
import type { IGetTeamPlayersInput } from "@/applications/usecases/player/get-team-players.usecase";
import type {
  IGetUserPlayersInput,
  PlayerWithTeamName,
} from "@/applications/usecases/player/get-user-players.usecase";
import type { IRemovePlayerInput } from "@/applications/usecases/player/remove-player.usecase";
import type { IUpdatePlayerInfoInput } from "@/applications/usecases/player/update-player-info.usecase";
import { NotFoundError, PlayerReason } from "@/entities/errors";
import type { Player } from "@/entities/player";
import {
  makeCreatePlayerUseCase,
  makeGetPlayerUseCase,
  makeGetTeamPlayersUseCase,
  makeGetUserPlayersUseCase,
  makeRemovePlayerUseCase,
  makeUpdatePlayerInfoUseCase,
} from "@/infrastructure/di/usecases";

export const getPlayerController = async (
  input: IGetPlayerInput,
): Promise<Player> => {
  const useCase = makeGetPlayerUseCase();
  const player = await useCase.execute(input);
  if (!player) {
    throw new NotFoundError(PlayerReason.PLAYER_NOT_FOUND, "Player not found");
  }
  return player;
};

export const getTeamPlayersController = async (
  input: IGetTeamPlayersInput,
): Promise<Player[]> => {
  const useCase = makeGetTeamPlayersUseCase();
  return await useCase.execute(input);
};

export const getUserPlayersController = async (
  input: IGetUserPlayersInput,
): Promise<PlayerWithTeamName[]> => {
  const useCase = makeGetUserPlayersUseCase();
  return await useCase.execute(input);
};

export const createPlayerController = async (
  input: ICreatePlayerInput,
): Promise<Player> => {
  const useCase = makeCreatePlayerUseCase();
  return await useCase.execute(input);
};

export const updatePlayerController = async (
  input: IUpdatePlayerInfoInput,
): Promise<Player> => {
  const useCase = makeUpdatePlayerInfoUseCase();
  return await useCase.execute(input);
};

export const removePlayerController = async (
  input: IRemovePlayerInput,
): Promise<{ success: boolean }> => {
  const useCase = makeRemovePlayerUseCase();
  return await useCase.execute(input);
};
