import {
  createMockAuthenticationService,
  createMockAuthorizationService,
} from "@test/support/doubles/services";
import { createMockGameRepository } from "@test/support/doubles/repositories";
import { createUser } from "@test/support/fixtures/entities";
import { CreateSetUseCase } from "@/applications/usecases/game/create-set.usecase";
import { NotFoundError } from "@/entities/errors";
import type { Set, SetLineup } from "@/entities/game";
import { beforeEach, describe, expect, it } from "vitest";

let mockGameRepository: ReturnType<typeof createMockGameRepository>;
let mockAuthService: ReturnType<typeof createMockAuthenticationService>;
let mockAuthzService: ReturnType<typeof createMockAuthorizationService>;

beforeEach(() => {
  mockGameRepository = createMockGameRepository();
  mockAuthService = createMockAuthenticationService();
  mockAuthzService = createMockAuthorizationService();
  mockAuthService.verifySession.mockResolvedValue(createUser());
});

describe("CreateSetUseCase", () => {
  it("throws NotFoundError when game not found", async () => {
    mockGameRepository.findById.mockResolvedValue(null);
    const useCase = new CreateSetUseCase(
      mockGameRepository,
      mockAuthService,
      mockAuthzService,
    );

    await expect(
      useCase.execute({
        params: { gameId: "game-1", setIndex: 0 },
        data: {
          lineup: {} as unknown as SetLineup,
          options: {} as unknown as Set["options"],
          targetScore: 25,
        },
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
