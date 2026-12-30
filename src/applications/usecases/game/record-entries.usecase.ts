import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import type { IAuthenticationService } from "@/applications/services/auth/authentication.service.interface";
import type { IAuthorizationService } from "@/applications/services/auth/authorization.service.interface";
import { completeSetWithRetry } from "@/applications/usecases/game/complete-set-with-retry";
import {
  AuthenticationError,
  AuthReason,
  NotFoundError,
  GameReason,
} from "@/entities/errors";
import {
  deriveResultChanges,
  type Entry,
  type SubmittedEntry,
} from "@/entities/game";
import { PlayerRole } from "@/entities/player";

export interface IRecordEntriesInput {
  params: { gameId: string; setIndex: number };
  expectedRecorder?: string;
  data: (SubmittedEntry & { at: Date })[];
}

export type IRecordEntriesOutput = {
  entries: Entry[];
  setCompletionConfirmed?: boolean;
};

export interface IRecordEntriesUseCase {
  execute(input: IRecordEntriesInput): Promise<IRecordEntriesOutput>;
}

export class RecordEntriesUseCase implements IRecordEntriesUseCase {
  constructor(
    private gameRepository: IGameRepository,
    private authenticationService: IAuthenticationService,
    private authorizationService: IAuthorizationService,
  ) {}

  async execute(input: IRecordEntriesInput): Promise<IRecordEntriesOutput> {
    const { params, data } = input;
    const { gameId, setIndex } = params;
    const user = await this.authenticationService.verifySession();
    if (
      input.expectedRecorder !== undefined &&
      input.expectedRecorder !== user.id
    ) {
      throw new AuthenticationError(
        AuthReason.INVALID_SESSION,
        "The signed-in recorder changed",
      );
    }

    const game = await this.gameRepository.findById(gameId);
    if (!game)
      throw new NotFoundError(GameReason.GAME_NOT_FOUND, "Game not found");

    const operator = await this.authorizationService.verifyTeamRole(
      game.teamId.toString(),
      user.id.toString(),
      PlayerRole.MEMBER,
    );

    const written = await this.gameRepository.upsertEntries(
      { gameId, setIndex },
      data.map(({ at, ...entry }) => ({ entry, at })),
      operator.id,
    );

    const { entries } = written.sets[setIndex]!;
    const unsaved = deriveResultChanges(written, setIndex);
    if (!unsaved) return { entries };

    const isConfirmed = await completeSetWithRetry(this.gameRepository, {
      gameId,
      setIndex,
    });
    return unsaved.sets.includes(setIndex)
      ? { entries, setCompletionConfirmed: isConfirmed }
      : { entries };
  }
}
