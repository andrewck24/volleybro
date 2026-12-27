import type { Mock } from "vitest";
import { createMockUserRepository } from "@test/support/doubles/repositories";
import { createUser } from "@test/support/fixtures/entities";
import { AuthenticationError } from "@/entities/errors";
import { AuthenticationService } from "@/infrastructure/services/auth/authentication.service";

vi.mock("@/infrastructure/auth/auth", () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

import { auth } from "@/infrastructure/auth/auth";
const mockGetSession = auth.api.getSession as unknown as Mock;

describe("AuthenticationService", () => {
  let service: AuthenticationService;
  let mockUserRepository: ReturnType<typeof createMockUserRepository>;

  const mockUser = createUser();

  beforeEach(() => {
    vi.clearAllMocks();
    mockUserRepository = createMockUserRepository();
    service = new AuthenticationService(mockUserRepository);
  });

  describe("invalid session → AuthenticationError", () => {
    it("throws AuthenticationError when session is null", async () => {
      mockGetSession.mockResolvedValue(null);

      await expect(service.verifySession()).rejects.toBeInstanceOf(
        AuthenticationError,
      );
    });
  });

  describe("user not found → AuthenticationError", () => {
    it("throws AuthenticationError when user does not exist in repository", async () => {
      mockGetSession.mockResolvedValue({ user: { id: "user-1" } });
      mockUserRepository.findById.mockResolvedValue(null);

      await expect(service.verifySession()).rejects.toBeInstanceOf(
        AuthenticationError,
      );
    });
  });

  describe("valid session", () => {
    it("returns user when session and user are valid", async () => {
      mockGetSession.mockResolvedValue({ user: { id: "user-1" } });
      mockUserRepository.findById.mockResolvedValue(mockUser);

      const result = await service.verifySession();
      expect(result).toBe(mockUser);
    });
  });
});
