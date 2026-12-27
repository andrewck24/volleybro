import type { Mocked } from "vitest";
import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import type { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import type { ITeamRepository } from "@/applications/repositories/team.repository.interface";
import type { IUserRepository } from "@/applications/repositories/user.repository.interface";

export function createMockPlayerRepository(): Mocked<IPlayerRepository> {
  return {
    findById: vi.fn(),
    findByTeamId: vi.fn(),
    findByUserId: vi.fn(),
    findByUserIdOrInvitedEmail: vi.fn(),
    findInvitedByTeamIdAndEmail: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateRoleIf: vi.fn(),
    updateIf: vi.fn(),
    delete: vi.fn(),
    findByTeamIdAndUserId: vi.fn(),
    linkUserToInvitations: vi.fn(),
  };
}

export function createMockTeamRepository(): Mocked<ITeamRepository> {
  return {
    findById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    transferOwnership: vi.fn(),
    updateLineups: vi.fn(),
    removeNonOwnerFromLineups: vi.fn().mockResolvedValue(true),
  };
}

export function createMockGameRepository(): Mocked<IGameRepository> {
  return {
    findById: vi.fn(),
    create: vi.fn(),
    addSet: vi.fn(),
    updateSet: vi.fn(),
    upsertEntries: vi.fn(),
    completeSet: vi.fn(),
    changeTargetScore: vi.fn(),
    updateMatchInfo: vi.fn(),
    changeScoring: vi.fn(),
    changeSetResult: vi.fn(),
    changeMatchResult: vi.fn(),
    findGameSummaries: vi.fn(),
  };
}

export function createMockUserRepository(): Mocked<IUserRepository> {
  return {
    findById: vi.fn(),
    findByEmail: vi.fn(),
  };
}
