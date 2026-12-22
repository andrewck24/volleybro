import { ChangeScoringUseCase } from "@/applications/usecases/game/change-scoring.usecase";
import { AuthorizationError, NotFoundError } from "@/entities/errors";
import { PlayerRole } from "@/entities/player";
import { createMockGameRepository } from "@test/support/doubles/repositories";
import {
  createMockAuthenticationService,
  createMockAuthorizationService,
} from "@test/support/doubles/services";
import { createGame, createUser } from "@test/support/fixtures/entities";

const setUp = () => {
  const repository = createMockGameRepository();
  const authentication = createMockAuthenticationService();
  const authorization = createMockAuthorizationService();
  authentication.verifySession.mockResolvedValue(createUser());
  const useCase = new ChangeScoringUseCase(
    repository,
    authentication,
    authorization,
  );
  return { repository, authorization, useCase };
};

const input = {
  params: { gameId: "game-1" },
  data: {
    expected: { setCount: 5, targetScore: 25, decidingSetPoints: 15 },
    requested: { setCount: 3, targetScore: 25, decidingSetPoints: 15 },
  },
};

describe("ChangeScoringUseCase", () => {
  it("refuses a game that does not exist", async () => {
    const { repository, useCase } = setUp();
    repository.findById.mockResolvedValue(null);

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(NotFoundError);
    expect(repository.changeScoring).not.toHaveBeenCalled();
  });

  it("writes nothing for someone who may not record in the game's team", async () => {
    const { repository, authorization, useCase } = setUp();
    const game = createGame();
    repository.findById.mockResolvedValue(game);
    authorization.verifyTeamRole.mockRejectedValue(
      new AuthorizationError("NOT_TEAM_MEMBER", "Not a member"),
    );

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(
      AuthorizationError,
    );
    expect(authorization.verifyTeamRole).toHaveBeenCalledWith(
      game.teamId,
      createUser().id,
      PlayerRole.MEMBER,
    );
    expect(repository.changeScoring).not.toHaveBeenCalled();
  });
});
