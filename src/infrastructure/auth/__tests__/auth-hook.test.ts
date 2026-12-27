import { createMockPlayerRepository } from "@test/support/doubles/repositories";
import { TransientError, CommonReason } from "@/entities/errors";
import { connectToMongoDB } from "@/infrastructure/db/mongoose/connect-to-mongodb";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { handleUserCreated } from "@/infrastructure/auth/auth-hook";

vi.mock("@/infrastructure/auth/auth", () => ({ auth: { api: {} } }));

describe("handleUserCreated (auth hook)", () => {
  const playerRepository = createMockPlayerRepository();

  beforeAll(() => {
    container.snapshot();
    container.rebind(TYPES.PlayerRepository).toConstantValue(playerRepository);
  });

  afterAll(() => {
    container.restore();
  });

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("connects to the database before linking pending invitations", async () => {
    const order: string[] = [];
    vi.mocked(connectToMongoDB).mockImplementation(async () => {
      order.push("connect");
      return undefined as never;
    });
    playerRepository.linkUserToInvitations.mockImplementation(async () => {
      order.push("link");
      return 2;
    });

    await handleUserCreated({ id: "user-1", email: "test@example.com" });

    expect(order).toEqual(["connect", "link"]);
    expect(playerRepository.linkUserToInvitations).toHaveBeenCalledWith(
      "test@example.com",
      "user-1",
    );
  });

  it("logs connection failures and continues the auth flow", async () => {
    vi.mocked(connectToMongoDB).mockRejectedValue(new Error("no server"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    playerRepository.linkUserToInvitations.mockResolvedValue(1);

    await expect(
      handleUserCreated({ id: "user-1", email: "test@example.com" }),
    ).resolves.toBeUndefined();

    expect(log).toHaveBeenCalled();
    expect(playerRepository.linkUserToInvitations).toHaveBeenCalledWith(
      "test@example.com",
      "user-1",
    );
    log.mockRestore();
  });

  it("should retry LinkPendingInvitationsUseCase once on transient failure", async () => {
    playerRepository.linkUserToInvitations
      .mockRejectedValueOnce(
        new TransientError(CommonReason.UNHANDLED_ERROR, "DB timeout"),
      )
      .mockResolvedValueOnce(1);

    await handleUserCreated({ id: "user-1", email: "test@example.com" });

    expect(playerRepository.linkUserToInvitations).toHaveBeenCalledTimes(2);
  });

  it("should log and continue if both link invitations attempts fail", async () => {
    playerRepository.linkUserToInvitations.mockRejectedValue(
      new TransientError(CommonReason.UNHANDLED_ERROR, "DB timeout"),
    );

    await expect(
      handleUserCreated({ id: "user-1", email: "test@example.com" }),
    ).resolves.not.toThrow();

    expect(playerRepository.linkUserToInvitations).toHaveBeenCalledTimes(2);
  });

  const transient = () =>
    new TransientError(CommonReason.UNHANDLED_ERROR, "DB timeout");
  const link = playerRepository.linkUserToInvitations;

  it.each([
    ["links invitations", () => link.mockResolvedValue(1)],
    [
      "fails to link invitations",
      () => link.mockRejectedValue(new Error("write failed")),
    ],
    [
      "links invitations on retry",
      () => link.mockRejectedValueOnce(transient()).mockResolvedValueOnce(1),
    ],
    [
      "fails to link invitations on retry",
      () => link.mockRejectedValue(transient()),
    ],
  ])("logs the user id, not the email, when it %s", async (_, arrange) => {
    const logs = [
      vi.spyOn(console, "log").mockImplementation(() => {}),
      vi.spyOn(console, "warn").mockImplementation(() => {}),
      vi.spyOn(console, "error").mockImplementation(() => {}),
    ];
    arrange();

    await handleUserCreated({ id: "user-1", email: "test@example.com" });

    const lines = logs.flatMap((spy) => spy.mock.calls.map(String));
    expect(lines.some((line) => line.includes("user-1"))).toBe(true);
    expect(lines.join("\n")).not.toContain("test@example.com");
    logs.forEach((spy) => spy.mockRestore());
  });
});
