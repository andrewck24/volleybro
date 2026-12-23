import type { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import type { ITeamRepository } from "@/applications/repositories/team.repository.interface";
import type { ITransactionRunner } from "@/applications/services/transaction/transaction-runner.interface";
import type { ICreateInvitationUseCase } from "@/applications/usecases/player/create-invitation.usecase";
import type { ILeaveTeamUseCase } from "@/applications/usecases/player/leave-team.usecase";
import type { IRemovePlayerUseCase } from "@/applications/usecases/player/remove-player.usecase";
import { LeaveTeamUseCase } from "@/applications/usecases/player/leave-team.usecase";
import { RemovePlayerUseCase } from "@/applications/usecases/player/remove-player.usecase";
import { TransferOwnershipUseCase } from "@/applications/usecases/player/transfer-ownership.usecase";
import {
  ConflictError,
  AuthorizationError,
  PlayerReason,
} from "@/entities/errors";
import { PlayerRole, PlayerStatus } from "@/entities/player";
import { PlayerModel } from "@/infrastructure/db/mongoose/schemas/player";
import { Team as TeamModel } from "@/infrastructure/db/mongoose/schemas/team";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { barrier, releaseGates } from "@test/support/gates";
import { withFailPoint } from "../support/failpoint";
import { createMembership } from "../support/membership";
import { oid } from "../support/seed";
import mongoose from "mongoose";

const createAdminMembership = () => createMembership(PlayerRole.ADMIN);

const createUnlistedTargetWithOtherAdmin = async () => {
  const membership = await createAdminMembership();
  await TeamModel.updateOne({ _id: membership.teamId }, { lineups: [] });
  const adminUserId = oid();
  await PlayerModel.create({
    name: "Other admin",
    status: PlayerStatus.JOINED,
    teamId: membership.teamId,
    userId: adminUserId,
    role: PlayerRole.ADMIN,
  });
  return { ...membership, adminUserId };
};

const leaveTeam = (playerId: string, userId: string) =>
  container
    .get<ILeaveTeamUseCase>(TYPES.LeaveTeamUseCase)
    .execute({ playerId, userId });

const removePlayer = (playerId: string, userId: string) =>
  container
    .get<IRemovePlayerUseCase>(TYPES.RemovePlayerUseCase)
    .execute({ playerId, userId });

const teamRepository = () =>
  container.get<ITeamRepository>(TYPES.TeamRepository);
const playerRepository = () =>
  container.get<IPlayerRepository>(TYPES.PlayerRepository);
const transactionRunner = () =>
  container.get<ITransactionRunner>(TYPES.TransactionRunner);

const runWithSnapshotBeforeConcurrentCommit = (
  teamId: string,
  compete: () => Promise<unknown>,
): ITransactionRunner => {
  let hasCommitted = false;
  return {
    run: (operation) =>
      transactionRunner().run(async () => {
        if (!hasCommitted) {
          await teamRepository().findById(teamId);
          await compete();
          hasCommitted = true;
        }
        return operation();
      }),
  };
};

const leaveTeamWith = (runner: ITransactionRunner) =>
  new LeaveTeamUseCase(playerRepository(), teamRepository(), runner);
const removePlayerWith = (runner: ITransactionRunner) =>
  new RemovePlayerUseCase(playerRepository(), teamRepository(), runner);
const transferOwnershipWith = (runner: ITransactionRunner) =>
  new TransferOwnershipUseCase(playerRepository(), teamRepository(), runner);

const transferOwnership = (
  teamId: string,
  newOwnerId: string,
  userId: string,
) =>
  container
    .get<TransferOwnershipUseCase>(TYPES.TransferOwnershipUseCase)
    .execute({ teamId, newOwnerId, userId });

const withWriteFailure = (
  run: () => Promise<unknown>,
  failure: { errorCode: number; errorLabels?: string[] },
) =>
  withFailPoint(
    { times: 1 },
    { failCommands: ["findAndModify"], ...failure },
    run,
  );

afterEach(() => {
  releaseGates();
  jest.restoreAllMocks();
});

const expectPlayerInLineup = async (teamId: string, playerId: string) => {
  const team = await TeamModel.findById(teamId).lean();
  expect(team?.lineups[0]?.starting[0]?.playerId?.toString()).toBe(playerId);
};

const expectPlayerOutOfLineup = async (teamId: string) => {
  const team = await TeamModel.findById(teamId).lean();
  expect(team?.lineups[0]?.starting[0]?.playerId).toBeNull();
};

const expectOwner = async (teamId: string, ownerPlayerId: string) => {
  const team = await TeamModel.findById(teamId).lean();
  expect(team?.ownerPlayerId?.toString()).toBe(ownerPlayerId);
};

const expectRefusal = async (
  attempt: Promise<unknown>,
  ErrorType: typeof AuthorizationError | typeof ConflictError,
  reason: PlayerReason,
  detail: string,
) => {
  await expect(attempt).rejects.toBeInstanceOf(ErrorType);
  await expect(attempt).rejects.toMatchObject({ detail, reason });
};

const playerSnapshot = async (playerId: string) =>
  (await PlayerModel.findById(playerId))?.toJSON();

describe("membership removal transactions", () => {
  it("rejects a delayed second leave and preserves the replacement invitation and lineups", async () => {
    const { teamId, playerId, playerUserId, ownerUserId } =
      await createMembership();
    const email = "new-invitee@example.com";
    const lineups = (await TeamModel.findById(teamId).orFail().lean()).lineups;
    const leave = leaveTeamWith({
      run: async (operation) => {
        await leaveTeam(playerId, playerUserId);
        await container
          .get<ICreateInvitationUseCase>(TYPES.CreateInvitationUseCase)
          .execute({
            playerId,
            email,
            role: PlayerRole.MEMBER,
            userId: ownerUserId,
          });
        await TeamModel.updateOne({ _id: teamId }, { $set: { lineups } });
        return transactionRunner().run(operation);
      },
    });

    await expect(
      leave.execute({ playerId, userId: playerUserId }),
    ).rejects.toMatchObject({
      httpStatus: 409,
    });

    expect(await playerRepository().findById(playerId)).toMatchObject({
      status: PlayerStatus.INVITED,
      email,
      role: PlayerRole.MEMBER,
    });
    expect((await TeamModel.findById(teamId).orFail().lean()).lineups).toEqual(
      lineups,
    );
  });

  it("rolls back lineup removal when leave's player update fails", async () => {
    const membership = await createMembership();
    const before = await playerSnapshot(membership.playerId);

    await expect(
      withWriteFailure(
        () => leaveTeam(membership.playerId, membership.playerUserId),
        { errorCode: 2 },
      ),
    ).rejects.toThrow();

    await expectPlayerInLineup(membership.teamId, membership.playerId);
    expect(await playerSnapshot(membership.playerId)).toEqual(before);
  });

  it("retries leave after one transient player update conflict", async () => {
    const membership = await createMembership();

    await withWriteFailure(
      () => leaveTeam(membership.playerId, membership.playerUserId),
      {
        errorCode: 112,
        errorLabels: ["TransientTransactionError"],
      },
    );

    await expectPlayerOutOfLineup(membership.teamId);
    const player = await PlayerModel.findById(membership.playerId).lean();
    expect(player).toMatchObject({
      status: PlayerStatus.NONE,
      teamId: expect.anything(),
    });
    expect(player?.teamId?.toString()).toBe(membership.teamId);
    expect(player?.userId).toBeUndefined();
    expect(player?.email).toBeUndefined();
    expect(player?.role).toBeUndefined();
  });

  it("rolls back lineup removal when remove's player delete fails", async () => {
    const membership = await createMembership();
    const before = await playerSnapshot(membership.playerId);

    await expect(
      withWriteFailure(
        () => removePlayer(membership.playerId, membership.ownerUserId),
        { errorCode: 2 },
      ),
    ).rejects.toThrow();

    await expectPlayerInLineup(membership.teamId, membership.playerId);
    expect(await playerSnapshot(membership.playerId)).toEqual(before);
  });

  it("retries remove after one transient player delete conflict", async () => {
    const membership = await createMembership();

    await withWriteFailure(
      () => removePlayer(membership.playerId, membership.ownerUserId),
      {
        errorCode: 112,
        errorLabels: ["TransientTransactionError"],
      },
    );

    await expectPlayerOutOfLineup(membership.teamId);
    expect(await PlayerModel.findById(membership.playerId)).toBeNull();
  });

  describe("transfer racing a departure while updatedAt stays the same", () => {
    beforeEach(() => {
      jest.spyOn(mongoose, "now").mockReturnValue(new Date("2026-01-01"));
    });

    it("refuses leave from a stale snapshot after a transfer made the unlisted leaver the owner", async () => {
      const membership = await createUnlistedTargetWithOtherAdmin();
      const before = await playerSnapshot(membership.playerId);
      const leave = leaveTeamWith(
        runWithSnapshotBeforeConcurrentCommit(membership.teamId, () =>
          transferOwnership(
            membership.teamId,
            membership.playerId,
            membership.ownerUserId,
          ),
        ),
      );

      await expectRefusal(
        leave.execute({
          playerId: membership.playerId,
          userId: membership.playerUserId,
        }),
        AuthorizationError,
        PlayerReason.OWNER_CANNOT_LEAVE,
        "Team owner cannot leave the team",
      );

      await expectOwner(membership.teamId, membership.playerId);
      expect(await playerSnapshot(membership.playerId)).toEqual({
        ...before,
        __v: expect.any(Number),
        updatedAt: expect.any(Date),
      });
    });

    it("refuses another admin’s removal from a stale snapshot after the unlisted target became owner", async () => {
      const membership = await createUnlistedTargetWithOtherAdmin();
      const before = await playerSnapshot(membership.playerId);
      const remove = removePlayerWith(
        runWithSnapshotBeforeConcurrentCommit(membership.teamId, () =>
          transferOwnership(
            membership.teamId,
            membership.playerId,
            membership.ownerUserId,
          ),
        ),
      );

      await expectRefusal(
        remove.execute({
          playerId: membership.playerId,
          userId: membership.adminUserId,
        }),
        AuthorizationError,
        PlayerReason.TARGET_IS_OWNER,
        "The owner can only leave the role by transferring it",
      );

      await expectOwner(membership.teamId, membership.playerId);
      expect(await playerSnapshot(membership.playerId)).toEqual({
        ...before,
        __v: expect.any(Number),
        updatedAt: expect.any(Date),
      });
    });

    it("rolls back transfer from a stale snapshot after the unlisted target left", async () => {
      const membership = await createUnlistedTargetWithOtherAdmin();
      const transfer = transferOwnershipWith(
        runWithSnapshotBeforeConcurrentCommit(membership.teamId, () =>
          leaveTeam(membership.playerId, membership.playerUserId),
        ),
      );

      await expectRefusal(
        transfer.execute({
          teamId: membership.teamId,
          newOwnerId: membership.playerId,
          userId: membership.ownerUserId,
        }),
        ConflictError,
        PlayerReason.TARGET_NOT_MEMBER,
        "Target player must be an active member of the team",
      );

      await expectOwner(membership.teamId, membership.ownerPlayerId);
      const player = await PlayerModel.findById(membership.playerId).lean();
      expect(player).toMatchObject({ status: PlayerStatus.NONE });
      expect(player?.userId).toBeUndefined();
      expect(player?.role).toBeUndefined();
    });

    it("rolls back transfer from a stale snapshot after another admin removed the unlisted target", async () => {
      const membership = await createUnlistedTargetWithOtherAdmin();
      const transfer = transferOwnershipWith(
        runWithSnapshotBeforeConcurrentCommit(membership.teamId, () =>
          removePlayer(membership.playerId, membership.adminUserId),
        ),
      );

      await expectRefusal(
        transfer.execute({
          teamId: membership.teamId,
          newOwnerId: membership.playerId,
          userId: membership.ownerUserId,
        }),
        ConflictError,
        PlayerReason.TARGET_NOT_MEMBER,
        "Target player must be an active member of the team",
      );

      await expectOwner(membership.teamId, membership.ownerPlayerId);
      expect(await PlayerModel.findById(membership.playerId)).toBeNull();
    });
  });

  it("conflicts ownership transfer with concurrent removal", async () => {
    const membership = await createAdminMembership();
    const transactionBarrier = barrier(2);
    const runner: ITransactionRunner = {
      async run<T>(operation: () => Promise<T>): Promise<T> {
        return transactionRunner().run(async () => {
          await transactionBarrier.wait();
          return operation();
        });
      },
    };
    const operations = [
      transferOwnershipWith(runner).execute({
        teamId: membership.teamId,
        newOwnerId: membership.playerId,
        userId: membership.ownerUserId,
      }),
      removePlayerWith(runner).execute({
        playerId: membership.playerId,
        userId: membership.ownerUserId,
      }),
    ];
    try {
      const settledBeforeBothTransactions = Promise.race(
        operations.map((operation) =>
          operation.then(() =>
            Promise.reject(
              new Error(
                "An operation finished before both transactions started",
              ),
            ),
          ),
        ),
      );
      await Promise.race([
        transactionBarrier.ready,
        settledBeforeBothTransactions,
      ]);
    } finally {
      transactionBarrier.release();
      await Promise.allSettled(operations);
    }
    const results = await Promise.allSettled(operations);

    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const target = await PlayerModel.findById(membership.playerId).lean();
    if (target) {
      expect(target.status).toBe(PlayerStatus.JOINED);
      expect(target.role).toBe(PlayerRole.ADMIN);
      await expectOwner(membership.teamId, membership.playerId);
      await expectPlayerInLineup(membership.teamId, membership.playerId);
    } else {
      await expectOwner(membership.teamId, membership.ownerPlayerId);
      await expectPlayerOutOfLineup(membership.teamId);
    }
  });

  it("retries transfer after one transient team write conflict", async () => {
    const membership = await createAdminMembership();

    await withWriteFailure(
      () =>
        transferOwnership(
          membership.teamId,
          membership.playerId,
          membership.ownerUserId,
        ),
      { errorCode: 112, errorLabels: ["TransientTransactionError"] },
    );

    await expectOwner(membership.teamId, membership.playerId);
    expect(
      await PlayerModel.findById(membership.playerId).lean(),
    ).toMatchObject({ status: PlayerStatus.JOINED, role: PlayerRole.ADMIN });
  });

  it("writes the team document when the removed player is in no lineup", async () => {
    const membership = await createMembership();
    const oldUpdatedAt = new Date(0);
    await TeamModel.updateOne(
      { _id: membership.teamId },
      { $set: { lineups: [], updatedAt: oldUpdatedAt } },
      { timestamps: false },
    );

    expect(
      await teamRepository().removeNonOwnerFromLineups(
        membership.teamId,
        membership.playerId,
      ),
    ).toBe(true);
    const updated = await TeamModel.findById(membership.teamId);

    expect(updated?.lineups).toEqual([]);
    expect((updated?.get("updatedAt") as Date).getTime()).toBeGreaterThan(
      oldUpdatedAt.getTime(),
    );
  });
});
