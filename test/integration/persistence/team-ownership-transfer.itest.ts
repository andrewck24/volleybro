import type { ITransferOwnershipUseCase } from "@/applications/usecases/player/transfer-ownership.usecase";
import type { IUpdateRoleUseCase } from "@/applications/usecases/player/update-role.usecase";
import { AuthorizationError, PlayerReason } from "@/entities/errors";
import { PlayerRole, PlayerStatus } from "@/entities/player";
import { PlayerModel } from "@/infrastructure/db/mongoose/schemas/player";
import { Team as TeamModel } from "@/infrastructure/db/mongoose/schemas/team";
import { PlayerRepositoryImpl } from "@/infrastructure/db/repositories/player.repository.mongo";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { deferred, releaseGates } from "@test/support/gates";
import mongoose from "mongoose";
import { withFailPoint } from "../support/failpoint";
import { oid } from "../support/seed";

const createMembership = async (targetRole: PlayerRole) => {
  const teamId = oid();
  const ownerPlayerId = oid();
  const ownerUserId = oid();
  const targetPlayerId = oid();

  await TeamModel.create({ _id: teamId, name: "Transfer", ownerPlayerId });
  await PlayerModel.create([
    {
      _id: ownerPlayerId,
      name: "Owner",
      status: PlayerStatus.JOINED,
      teamId,
      userId: ownerUserId,
      role: PlayerRole.ADMIN,
    },
    {
      _id: targetPlayerId,
      name: "Target",
      status: PlayerStatus.JOINED,
      teamId,
      userId: oid(),
      role: targetRole,
    },
  ]);

  return { teamId, ownerPlayerId, ownerUserId, targetPlayerId };
};

type Membership = Awaited<ReturnType<typeof createMembership>>;

const transferToTarget = ({
  teamId,
  targetPlayerId,
  ownerUserId,
}: Membership) =>
  container
    .get<ITransferOwnershipUseCase>(TYPES.TransferOwnershipUseCase)
    .execute({ teamId, newOwnerId: targetPlayerId, userId: ownerUserId });

const demoteTarget = ({ targetPlayerId, ownerUserId }: Membership) =>
  container.get<IUpdateRoleUseCase>(TYPES.UpdateRoleUseCase).execute({
    playerId: targetPlayerId,
    newRole: PlayerRole.MEMBER,
    userId: ownerUserId,
  });

const pauseNextRoleWrite = () => {
  const reached = deferred();
  const resumed = deferred();
  const write = PlayerRepositoryImpl.prototype.updateRoleIf;
  jest
    .spyOn(PlayerRepositoryImpl.prototype, "updateRoleIf")
    .mockImplementationOnce(async function (
      this: PlayerRepositoryImpl,
      ...args
    ) {
      reached.release();
      await resumed.promise;
      return write.apply(this, args);
    });
  return { reached: reached.promise, resume: resumed.release };
};

const readOwnership = async (membership: Membership) => {
  const team = await TeamModel.findById(membership.teamId).lean();
  const roleOf = async (playerId: string) =>
    (await PlayerModel.findById(playerId).lean())?.role;
  return {
    ownerPlayerId: team?.ownerPlayerId?.toString(),
    targetRole: await roleOf(membership.targetPlayerId),
    previousOwnerRole: await roleOf(membership.ownerPlayerId),
  };
};

const ownedByAdminTarget = ({ targetPlayerId }: Membership) => ({
  ownerPlayerId: targetPlayerId,
  targetRole: PlayerRole.ADMIN,
  previousOwnerRole: PlayerRole.ADMIN,
});

const expectOwnerRefusal = async (demotion: Promise<unknown>) => {
  await expect(demotion).rejects.toBeInstanceOf(AuthorizationError);
  await expect(demotion).rejects.toMatchObject({
    reason: PlayerReason.TARGET_IS_OWNER,
  });
};

beforeEach(() => {
  jest.spyOn(mongoose, "now").mockReturnValue(new Date("2026-01-01"));
});

afterEach(() => {
  releaseGates();
  jest.restoreAllMocks();
});

describe("ownership transfer and demotion of the same player", () => {
  it("promotes the new owner again when the demotion commits before the transfer", async () => {
    const membership = await createMembership(PlayerRole.ADMIN);

    await demoteTarget(membership);
    await transferToTarget(membership);

    expect(await readOwnership(membership)).toEqual(
      ownedByAdminTarget(membership),
    );
  });

  it("refuses the demotion when it starts after the transfer", async () => {
    const membership = await createMembership(PlayerRole.ADMIN);

    await transferToTarget(membership);
    await expectOwnerRefusal(demoteTarget(membership));

    expect(await readOwnership(membership)).toEqual(
      ownedByAdminTarget(membership),
    );
  });

  it("refuses a demotion that passed its check before the transfer committed", async () => {
    const membership = await createMembership(PlayerRole.ADMIN);
    const roleWrite = pauseNextRoleWrite();

    const demotion = demoteTarget(membership);
    await roleWrite.reached;
    await transferToTarget(membership);
    roleWrite.resume();
    const [outcome] = await Promise.allSettled([demotion]);

    expect(await readOwnership(membership)).toEqual(
      ownedByAdminTarget(membership),
    );
    expect(outcome.status).toBe("rejected");
    await expectOwnerRefusal(demotion);
  });

  it("promotes the new owner when a demotion commits after the transfer read an admin", async () => {
    const membership = await createMembership(PlayerRole.ADMIN);
    const roleWrite = pauseNextRoleWrite();

    const transfer = transferToTarget(membership);
    await roleWrite.reached;
    await demoteTarget(membership);
    roleWrite.resume();
    await transfer;

    expect(await readOwnership(membership)).toEqual(
      ownedByAdminTarget(membership),
    );
  });
});

it("keeps the old owner and the target's role when the promotion write fails", async () => {
  const membership = await createMembership(PlayerRole.MEMBER);

  await expect(
    withFailPoint(
      { skip: 1 },
      { failCommands: ["findAndModify"], errorCode: 2 },
      () => transferToTarget(membership),
    ),
  ).rejects.toThrow();

  expect(await readOwnership(membership)).toEqual({
    ownerPlayerId: membership.ownerPlayerId,
    targetRole: PlayerRole.MEMBER,
    previousOwnerRole: PlayerRole.ADMIN,
  });
});
