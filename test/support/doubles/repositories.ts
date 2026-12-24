import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import type { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import type { ITeamRepository } from "@/applications/repositories/team.repository.interface";
import type { IUserRepository } from "@/applications/repositories/user.repository.interface";

export function createMockPlayerRepository(): jest.Mocked<IPlayerRepository> {
  return {
    findById: jest.fn(),
    findByTeamId: jest.fn(),
    findByUserId: jest.fn(),
    findByUserIdOrInvitedEmail: jest.fn(),
    findInvitedByTeamIdAndEmail: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateRoleIf: jest.fn(),
    updateIf: jest.fn(),
    delete: jest.fn(),
    findByTeamIdAndUserId: jest.fn(),
    linkUserToInvitations: jest.fn(),
  };
}

export function createMockTeamRepository(): jest.Mocked<ITeamRepository> {
  return {
    findById: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    transferOwnership: jest.fn(),
    updateLineups: jest.fn(),
    removeNonOwnerFromLineups: jest.fn().mockResolvedValue(true),
  };
}

export function createMockGameRepository(): jest.Mocked<IGameRepository> {
  return {
    findById: jest.fn(),
    create: jest.fn(),
    addSet: jest.fn(),
    updateSet: jest.fn(),
    upsertEntries: jest.fn(),
    completeSet: jest.fn(),
    changeTargetScore: jest.fn(),
    changeScoring: jest.fn(),
    changeSetResult: jest.fn(),
    changeMatchResult: jest.fn(),
    findGameSummaries: jest.fn(),
  };
}

export function createMockUserRepository(): jest.Mocked<IUserRepository> {
  return {
    findById: jest.fn(),
    findByEmail: jest.fn(),
  };
}
