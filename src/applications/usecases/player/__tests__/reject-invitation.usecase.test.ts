import {
  createInvitedPlayer,
  createUnlinkedPlayer,
} from "@test/support/fixtures/entities";
import { createMockPlayerRepository } from "@test/support/doubles/repositories";
import { RejectInvitationUseCase } from "@/applications/usecases/player/reject-invitation.usecase";
import { AuthorizationError, NotFoundError } from "@/entities/errors";

describe("RejectInvitationUseCase", () => {
  let usecase: RejectInvitationUseCase;
  let mockPlayerRepository: ReturnType<typeof createMockPlayerRepository>;

  const invitedPlayer = createInvitedPlayer({
    name: "test",
    userId: "user-1",
    number: undefined,
    position: undefined,
  });

  beforeEach(() => {
    mockPlayerRepository = createMockPlayerRepository();
    usecase = new RejectInvitationUseCase(mockPlayerRepository);
  });

  it("should throw error if userId does not match invited recipient", async () => {
    mockPlayerRepository.findById.mockResolvedValue(invitedPlayer);

    await expect(
      usecase.execute({ playerId: "player-1", userId: "wrong-user" }),
    ).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("should throw error if player not found", async () => {
    mockPlayerRepository.findById.mockResolvedValue(null);

    await expect(
      usecase.execute({ playerId: "nonexistent", userId: "user-1" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("should throw error if player status is not INVITED", async () => {
    const nonePlayer = createUnlinkedPlayer();
    mockPlayerRepository.findById.mockResolvedValue(nonePlayer);

    await expect(
      usecase.execute({ playerId: "player-1", userId: "user-1" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
