import type { Mocked, MockedFunction } from "vitest";
import { createPlayer } from "@test/support/fixtures/entities";
import type { IAuthenticationService } from "@/applications/services/auth/authentication.service.interface";
import type { IAuthorizationService } from "@/applications/services/auth/authorization.service.interface";
import type { ITransactionRunner } from "@/applications/services/transaction/transaction-runner.interface";

export function createMockAuthenticationService(): Mocked<IAuthenticationService> {
  return {
    verifySession: vi.fn(),
  };
}

export function createMockAuthorizationService(): Mocked<IAuthorizationService> {
  return {
    verifyTeamRole: vi.fn().mockResolvedValue(createPlayer()),
    verifyIsTeamAdmin: vi.fn(),
  };
}

export function createMockTransactionRunner(): Mocked<ITransactionRunner> {
  return {
    run: vi.fn((fn: () => Promise<unknown>) => fn()) as MockedFunction<
      ITransactionRunner["run"]
    >,
  };
}
