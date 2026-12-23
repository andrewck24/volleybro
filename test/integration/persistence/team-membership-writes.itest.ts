import type { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import type { IUserRepository } from "@/applications/repositories/user.repository.interface";
import type { IAuthorizationService } from "@/applications/services/auth/authorization.service.interface";
import type { ITeamRepository } from "@/applications/repositories/team.repository.interface";
import {
  AcceptInvitationUseCase,
  type IAcceptInvitationUseCase,
} from "@/applications/usecases/player/accept-invitation.usecase";
import {
  CancelInvitationUseCase,
  type ICancelInvitationUseCase,
} from "@/applications/usecases/player/cancel-invitation.usecase";
import {
  CreateInvitationUseCase,
  type ICreateInvitationUseCase,
} from "@/applications/usecases/player/create-invitation.usecase";
import type { ICreatePlayerUseCase } from "@/applications/usecases/player/create-player.usecase";
import {
  RejectInvitationUseCase,
  type IRejectInvitationUseCase,
} from "@/applications/usecases/player/reject-invitation.usecase";
import type { ILeaveTeamUseCase } from "@/applications/usecases/player/leave-team.usecase";
import type { IUpdateRoleUseCase } from "@/applications/usecases/player/update-role.usecase";
import { LinkPendingInvitationsUseCase } from "@/applications/usecases/user/link-pending-invitations.usecase";
import { PlayerRepositoryImpl } from "@/infrastructure/db/repositories/player.repository.mongo";
import { CommonReason, PlayerReason } from "@/entities/errors";
import { PlayerRole, PlayerStatus } from "@/entities/player";
import { PlayerModel } from "@/infrastructure/db/mongoose/schemas/player";
import { User as UserModel } from "@/infrastructure/db/mongoose/schemas/user";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { handleUserCreated } from "@/lib/auth-hook";
import mongoose from "mongoose";
import { useFakeAuth } from "../support/auth";
import { oid } from "../support/seed";

const players = () => container.get<IPlayerRepository>(TYPES.PlayerRepository);

const roster = (teamId: string) => players().findByTeamId(teamId);

describe("player writes leave the roster readable", () => {
  let teamId: string;
  const ownerUserId = "0".repeat(24);

  beforeEach(async () => {
    useFakeAuth();
    const team = await container
      .get<ITeamRepository>(TYPES.TeamRepository)
      .create({ name: "Roster Team", lineups: [] } as Parameters<
        ITeamRepository["create"]
      >[0]);
    teamId = team.id;
    const owner = await players().create({
      name: "Owner",
      status: PlayerStatus.JOINED,
      teamId,
      userId: ownerUserId,
      role: PlayerRole.ADMIN,
    });
    await container
      .get<ITeamRepository>(TYPES.TeamRepository)
      .update(teamId, { ownerPlayerId: owner.id });
  });

  const invite = (userId: string) =>
    players().create({
      name: "Invitee",
      status: PlayerStatus.INVITED,
      teamId,
      userId,
      role: PlayerRole.ADMIN,
    });

  it.each(["status", "userId", "email"] as const)(
    "rejects a conditional write with an undefined %s expectation",
    async (field) => {
      const invitee = await invite(oid());

      await expect(
        players().updateIf(
          invitee.id,
          { [field]: undefined },
          { name: "Changed" },
        ),
      ).rejects.toMatchObject({ reason: CommonReason.INVALID_INPUT });

      expect(await players().findById(invitee.id)).toEqual(invitee);
    },
  );

  it("joins the invitee with the role the invitation offered", async () => {
    const userId = oid();
    const invitee = await invite(userId);

    await container
      .get<IAcceptInvitationUseCase>(TYPES.AcceptInvitationUseCase)
      .execute({ playerId: invitee.id, userId });

    expect(await players().findById(invitee.id)).toMatchObject({
      status: PlayerStatus.JOINED,
      userId,
      role: PlayerRole.ADMIN,
    });
  });

  const cancelInvitation = (playerId: string) =>
    container
      .get<ICancelInvitationUseCase>(TYPES.CancelInvitationUseCase)
      .execute({ playerId, userId: ownerUserId });

  it("clears the account link and offered role when the invitee rejects", async () => {
    const userId = oid();
    const { id: playerId } = await invite(userId);
    await container
      .get<IRejectInvitationUseCase>(TYPES.RejectInvitationUseCase)
      .execute({ playerId, userId });

    const stored = await players().findById(playerId);
    expect(stored).toMatchObject({ status: PlayerStatus.NONE });
    expect(stored).not.toHaveProperty("userId");
    expect(stored).not.toHaveProperty("role");
  });

  const repositoryAfterRead = (
    interfere: (playerId: string) => Promise<unknown>,
  ) => {
    class ChangedAfterRead extends PlayerRepositoryImpl {
      override async findById(id: string) {
        const read = await super.findById(id);
        await interfere(id);
        return read;
      }
    }
    return new ChangedAfterRead();
  };

  const acceptAfter = (
    interfere: (playerId: string) => Promise<unknown>,
    input: { playerId: string; userId: string },
  ) =>
    new AcceptInvitationUseCase(repositoryAfterRead(interfere)).execute(input);

  const refusedAsNoLongerPending = {
    httpStatus: 409,
    reason: PlayerReason.NOT_INVITED,
  };

  it("joins with the new role when an admin changes the invitation after it was read", async () => {
    const userId = oid();
    const invitee = await invite(userId);
    const changeRole = (playerId: string) =>
      container.get<IUpdateRoleUseCase>(TYPES.UpdateRoleUseCase).execute({
        playerId,
        newRole: PlayerRole.MEMBER,
        userId: ownerUserId,
      });

    await acceptAfter(changeRole, { playerId: invitee.id, userId });

    expect(await players().findById(invitee.id)).toMatchObject({
      status: PlayerStatus.JOINED,
      userId,
      role: PlayerRole.MEMBER,
    });
  });

  it("refuses an accept when the invitation is cancelled after it was read", async () => {
    const userId = oid();
    const invitee = await invite(userId);

    const [accept] = await Promise.allSettled([
      acceptAfter(cancelInvitation, { playerId: invitee.id, userId }),
    ]);

    const stored = await players().findById(invitee.id);
    expect(stored).toMatchObject({ status: PlayerStatus.NONE });
    expect(stored).not.toHaveProperty("userId");
    expect(await roster(teamId)).toHaveLength(2);
    expect(accept).toMatchObject({
      status: "rejected",
      reason: refusedAsNoLongerPending,
    });
  });

  it("refuses an accept when the invitation passes to another account after it was read", async () => {
    const userId = oid();
    const otherUserId = oid();
    const invitee = await invite(userId);
    const reinviteOtherAccount = async (playerId: string) => {
      await cancelInvitation(playerId);
      await players().update(playerId, {
        status: PlayerStatus.INVITED,
        userId: otherUserId,
        role: PlayerRole.MEMBER,
      });
    };

    await expect(
      acceptAfter(reinviteOtherAccount, { playerId: invitee.id, userId }),
    ).rejects.toMatchObject(refusedAsNoLongerPending);

    expect(await players().findById(invitee.id)).toMatchObject({
      status: PlayerStatus.INVITED,
      userId: otherUserId,
    });
  });

  it("refuses the second of two accepts that both read a pending invitation", async () => {
    const userId = oid();
    const invitee = await invite(userId);
    const input = { playerId: invitee.id, userId };
    const acceptFirst = () =>
      container
        .get<IAcceptInvitationUseCase>(TYPES.AcceptInvitationUseCase)
        .execute(input);

    await expect(acceptAfter(acceptFirst, input)).rejects.toMatchObject(
      refusedAsNoLongerPending,
    );

    expect(await players().findById(invitee.id)).toMatchObject({
      status: PlayerStatus.JOINED,
      userId,
    });
  });

  const createInvitation = (playerId: string, email: string) =>
    container
      .get<ICreateInvitationUseCase>(TYPES.CreateInvitationUseCase)
      .execute({
        playerId,
        email,
        role: PlayerRole.MEMBER,
        userId: ownerUserId,
      });

  const cancelAfter = (
    interfere: (playerId: string) => Promise<unknown>,
    playerId: string,
  ) =>
    new CancelInvitationUseCase(
      repositoryAfterRead(interfere),
      container.get<IAuthorizationService>(TYPES.AuthorizationService),
    ).execute({ playerId, userId: oid() });

  it.each(["cancel", "reject"] as const)(
    "refuses a %s when the invitee joins after the invitation was read",
    async (action) => {
      const userId = oid();
      const { id: playerId } = await invite(userId);
      const acceptFirst = () =>
        container
          .get<IAcceptInvitationUseCase>(TYPES.AcceptInvitationUseCase)
          .execute({ playerId, userId });
      const response =
        action === "cancel"
          ? cancelAfter(acceptFirst, playerId)
          : new RejectInvitationUseCase(
              repositoryAfterRead(acceptFirst),
            ).execute({ playerId, userId });

      await expect(response).rejects.toMatchObject(refusedAsNoLongerPending);
      expect(await players().findById(playerId)).toMatchObject({
        status: PlayerStatus.JOINED,
        userId,
        role: PlayerRole.ADMIN,
      });
    },
  );

  it.each(["cancel", "reject"] as const)(
    "refuses a %s when an admin replaces the invitation after it was read",
    async (action) => {
      const userId = oid();
      const { id: playerId } = await invite(userId);
      const replacementEmail = "replacement@example.com";
      const replaceInvitation = async () => {
        await cancelInvitation(playerId);
        await createInvitation(playerId, replacementEmail);
      };
      const response =
        action === "cancel"
          ? cancelAfter(replaceInvitation, playerId)
          : new RejectInvitationUseCase(
              repositoryAfterRead(replaceInvitation),
            ).execute({ playerId, userId });

      await expect(response).rejects.toMatchObject(refusedAsNoLongerPending);
      expect(await players().findById(playerId)).toMatchObject({
        status: PlayerStatus.INVITED,
        email: replacementEmail,
        role: PlayerRole.MEMBER,
      });
    },
  );

  it("refuses a cancel when signup links the email invitation after it was read", async () => {
    const email = "signup@example.com";
    const { id: playerId } = await players().create({
      name: "Email invitee",
      teamId,
      status: PlayerStatus.INVITED,
      email,
      role: PlayerRole.ADMIN,
    });
    const userId = oid();

    await expect(
      cancelAfter(() => handleUserCreated({ id: userId, email }), playerId),
    ).rejects.toMatchObject(refusedAsNoLongerPending);

    const stored = await players().findById(playerId);
    expect(stored).toMatchObject({
      status: PlayerStatus.INVITED,
      userId,
      role: PlayerRole.ADMIN,
    });
    expect(stored).not.toHaveProperty("email");
  });

  it("refuses to create an invitation when another admin invites someone after the player was read", async () => {
    const { id: playerId } = await players().create({
      name: "Unlinked",
      teamId,
      status: PlayerStatus.NONE,
    });
    const firstEmail = "first@example.com";
    const create = new CreateInvitationUseCase(
      repositoryAfterRead(() => createInvitation(playerId, firstEmail)),
      container.get<IUserRepository>(TYPES.UserRepository),
      container.get<IAuthorizationService>(TYPES.AuthorizationService),
    );

    await expect(
      create.execute({
        playerId,
        email: "second@example.com",
        role: PlayerRole.ADMIN,
        userId: oid(),
      }),
    ).rejects.toMatchObject({
      httpStatus: 409,
      reason: PlayerReason.ALREADY_INVITED,
    });
    expect(await players().findById(playerId)).toMatchObject({
      status: PlayerStatus.INVITED,
      email: firstEmail,
      role: PlayerRole.MEMBER,
    });
  });

  it("rejects a roster read containing a document outside the player union", async () => {
    await PlayerModel.collection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      name: "Unknown status",
      status: "UNKNOWN",
      teamId: new mongoose.Types.ObjectId(teamId),
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);

    await expect(roster(teamId)).rejects.toThrow();
  });

  it("allows exactly one concurrent ownership transfer", async () => {
    const targets = await Promise.all(
      ["First", "Second"].map((name) =>
        players().create({
          name,
          status: PlayerStatus.JOINED,
          teamId,
          userId: oid(),
          role: PlayerRole.ADMIN,
        }),
      ),
    );
    const useCase = container.get<
      import("@/applications/usecases/player/transfer-ownership.usecase").ITransferOwnershipUseCase
    >(TYPES.TransferOwnershipUseCase);
    const results = await Promise.allSettled(
      targets.map((target) =>
        useCase.execute({ teamId, newOwnerId: target.id, userId: ownerUserId }),
      ),
    );
    const winners = results.filter((result) => result.status === "fulfilled");
    expect(winners).toHaveLength(1);
    const winner = winners[0];
    if (!winner || winner.status !== "fulfilled") throw new Error("No winner");
    const winningTarget =
      targets[results.findIndex((result) => result.status === "fulfilled")];
    expect(winner.value.ownerPlayerId).toBe(winningTarget?.id);
    expect(
      (
        await container
          .get<ITeamRepository>(TYPES.TeamRepository)
          .findById(teamId)
      )?.ownerPlayerId,
    ).toBe(winner.value.ownerPlayerId);
  });

  it("creates an unlinked player without a role", async () => {
    await container
      .get<ICreatePlayerUseCase>(TYPES.CreatePlayerUseCase)
      .execute({ teamId, data: { name: "Unlinked" }, userId: ownerUserId });

    const created = (await roster(teamId)).find((p) => p.name === "Unlinked");
    expect(created).toMatchObject({ status: PlayerStatus.NONE });
    expect(created).not.toHaveProperty("role");
    expect(created).not.toHaveProperty("userId");
  });

  it("creates an invitee holding only a lowercased email", async () => {
    await container
      .get<ICreatePlayerUseCase>(TYPES.CreatePlayerUseCase)
      .execute({
        teamId,
        data: {
          name: "Invitee",
          email: " Alice@Example.COM ",
          role: PlayerRole.ADMIN,
        },
        userId: ownerUserId,
      });

    const created = (await roster(teamId)).find((p) => p.name === "Invitee");
    expect(created).toMatchObject({
      status: PlayerStatus.INVITED,
      email: "alice@example.com",
      role: PlayerRole.ADMIN,
    });
    expect(created).not.toHaveProperty("userId");
  });

  it("keeps the roster readable after a role change on an invitee", async () => {
    const invitee = await players().create({
      name: "Invitee",
      status: PlayerStatus.INVITED,
      teamId,
      email: "bob@example.com",
      role: PlayerRole.MEMBER,
    });

    await container.get<IUpdateRoleUseCase>(TYPES.UpdateRoleUseCase).execute({
      playerId: invitee.id,
      newRole: PlayerRole.ADMIN,
      userId: ownerUserId,
    });

    expect(await roster(teamId)).toHaveLength(2);
    expect(await players().findById(invitee.id)).toMatchObject({
      status: PlayerStatus.INVITED,
      role: PlayerRole.ADMIN,
    });
  });

  it("clears role and email when a member leaves the team", async () => {
    const memberUserId = oid();
    const member = await players().create({
      name: "Member",
      status: PlayerStatus.JOINED,
      teamId,
      userId: memberUserId,
      role: PlayerRole.ADMIN,
    });

    await container
      .get<ILeaveTeamUseCase>(TYPES.LeaveTeamUseCase)
      .execute({ playerId: member.id, userId: memberUserId });

    expect(await roster(teamId)).toHaveLength(2);
    const left = await players().findById(member.id);
    expect(left).toMatchObject({ status: PlayerStatus.NONE });
    expect(left).not.toHaveProperty("role");
    expect(left).not.toHaveProperty("email");
  });
});

describe("invitations reach the account behind the address", () => {
  let teamId: string;
  const ownerUserId = "0".repeat(24);

  const register = async (email: string) => {
    const user = await UserModel.create({ name: email, email });
    return user._id!.toString();
  };

  const seatFor = async (name: string) =>
    (
      await container
        .get<ICreatePlayerUseCase>(TYPES.CreatePlayerUseCase)
        .execute({ teamId, data: { name }, userId: ownerUserId })
    ).id;

  const invite = (playerId: string, email: string) =>
    container
      .get<ICreateInvitationUseCase>(TYPES.CreateInvitationUseCase)
      .execute({
        playerId,
        email,
        role: PlayerRole.MEMBER,
        userId: ownerUserId,
      });

  const raceBothPreWriteChecks = () => {
    const spies = [
      jest
        .spyOn(PlayerRepositoryImpl.prototype, "findInvitedByTeamIdAndEmail")
        .mockResolvedValue(null),
      jest
        .spyOn(PlayerRepositoryImpl.prototype, "findByTeamIdAndUserId")
        .mockResolvedValue(null),
    ];
    return () => spies.forEach((spy) => spy.mockRestore());
  };

  const raceInvitationPreWriteCheck = () => {
    const spy = jest
      .spyOn(PlayerRepositoryImpl.prototype, "findInvitedByTeamIdAndEmail")
      .mockResolvedValue(null);
    return () => spy.mockRestore();
  };

  const buildInviteeIndexAfterUserIdIndexLikeExistingDatabases = async () => {
    const inviteeIndex = "teamId_1_inviteeEmail_1";
    await PlayerModel.init();
    const spec = (await PlayerModel.collection.indexes()).find(
      (index) => index.name === inviteeIndex,
    )!;
    await PlayerModel.collection.dropIndex(inviteeIndex);
    await PlayerModel.collection.createIndex(spec.key, {
      name: inviteeIndex,
      unique: true,
      partialFilterExpression: spec.partialFilterExpression,
    });
  };

  beforeEach(async () => {
    useFakeAuth();
    const team = await container
      .get<ITeamRepository>(TYPES.TeamRepository)
      .create({ name: "Invite Team", lineups: [] } as Parameters<
        ITeamRepository["create"]
      >[0]);
    teamId = team.id;
    const owner = await players().create({
      name: "Owner",
      status: PlayerStatus.JOINED,
      teamId,
      userId: ownerUserId,
      role: PlayerRole.ADMIN,
    });
    await container
      .get<ITeamRepository>(TYPES.TeamRepository)
      .update(teamId, { ownerPlayerId: owner.id });
  });

  it("links the invitation to the registered account, keeping no email", async () => {
    const userId = await register("alice@example.com");
    const seat = await seatFor("Alice");

    const invited = await invite(seat, "alice@example.com");

    expect(invited).toMatchObject({ status: PlayerStatus.INVITED, userId });
    expect(invited).not.toHaveProperty("email");
  });

  it("links pending invitations idempotently in one batch", async () => {
    const otherTeam = await container
      .get<ITeamRepository>(TYPES.TeamRepository)
      .create({ name: "Other Roster", lineups: [] } as Parameters<
        ITeamRepository["create"]
      >[0]);
    const userId = oid();
    const invitations = await Promise.all([
      players().create({
        name: "First Invite",
        status: PlayerStatus.INVITED,
        teamId,
        email: "alice@example.com",
        role: PlayerRole.MEMBER,
      }),
      players().create({
        name: "Second Invite",
        status: PlayerStatus.INVITED,
        teamId: otherTeam.id,
        email: "alice@example.com",
        role: PlayerRole.ADMIN,
      }),
    ]);
    const linkPendingInvitations = new LinkPendingInvitationsUseCase(players());

    expect(
      await linkPendingInvitations.execute({
        email: " Alice@Example.COM ",
        userId,
      }),
    ).toBe(2);
    for (const invitation of invitations) {
      const linked = await players().findById(invitation.id);
      expect(linked).toMatchObject({ status: PlayerStatus.INVITED, userId });
      expect(linked).not.toHaveProperty("email");
    }
    expect(
      await linkPendingInvitations.execute({
        email: " Alice@Example.COM ",
        userId,
      }),
    ).toBe(0);
  });

  it("links an address that differs only in case", async () => {
    const userId = await register("bob@example.com");
    const seat = await seatFor("Bob");

    expect(await invite(seat, " Bob@Example.COM ")).toMatchObject({ userId });
  });

  it("does not let a dot in the address reach another account", async () => {
    await register("axb@x.com");
    const seat = await seatFor("Dotted");

    const invited = await invite(seat, "a.b@x.com");

    expect(invited).toMatchObject({ email: "a.b@x.com" });
    expect(invited).not.toHaveProperty("userId");
  });

  it("refuses an account that already holds a seat on this team", async () => {
    const userId = await register("carol@example.com");
    await players().create({
      name: "Carol",
      status: PlayerStatus.JOINED,
      teamId,
      userId,
      role: PlayerRole.MEMBER,
    });
    const seat = await seatFor("Carol again");

    await expect(invite(seat, "carol@example.com")).rejects.toMatchObject({
      reason: PlayerReason.ALREADY_ON_ROSTER,
    });
  });

  it("refuses an unregistered address this team already invited", async () => {
    const first = await seatFor("Dave");
    await invite(first, "dave@example.com");
    const second = await seatFor("Dave again");

    await expect(invite(second, "dave@example.com")).rejects.toMatchObject({
      reason: PlayerReason.ALREADY_INVITED,
    });
  });

  it("refuses the second of two invitations that both passed the pre-write check", async () => {
    const byEmail = await seatFor("Frank");
    const byAccount = await seatFor("Frank again");
    await invite(byEmail, "frank@example.com");
    await register("frank@example.com");
    const restorePreWriteCheck = raceInvitationPreWriteCheck();

    try {
      await expect(
        invite(byAccount, "frank@example.com"),
      ).rejects.toMatchObject({ reason: PlayerReason.ALREADY_INVITED });
    } finally {
      restorePreWriteCheck();
    }

    const frank = (await roster(teamId)).filter(
      (p) => p.status === PlayerStatus.INVITED,
    );
    expect(frank).toHaveLength(1);
    expect(frank[0]).toMatchObject({ email: "frank@example.com" });
  });

  it("refuses the second of two email invitations to one address that both passed the pre-write check", async () => {
    const first = await seatFor("Gina");
    const second = await seatFor("Gina again");
    await invite(first, "gina@example.com");
    const restorePreWriteCheck = raceInvitationPreWriteCheck();

    try {
      await expect(invite(second, "gina@example.com")).rejects.toMatchObject({
        reason: PlayerReason.ALREADY_INVITED,
      });
    } finally {
      restorePreWriteCheck();
    }

    const invited = (await roster(teamId)).filter(
      (p) => p.status === PlayerStatus.INVITED,
    );
    expect(invited).toHaveLength(1);
  });

  it("refuses the second of two account invitations as already invited, whichever index fires first", async () => {
    const first = await seatFor("Hana");
    const second = await seatFor("Hana again");
    await register("hana@example.com");
    await invite(first, "hana@example.com");
    await buildInviteeIndexAfterUserIdIndexLikeExistingDatabases();
    const restorePreWriteChecks = raceBothPreWriteChecks();

    try {
      await expect(invite(second, "hana@example.com")).rejects.toMatchObject({
        reason: PlayerReason.ALREADY_INVITED,
      });
    } finally {
      restorePreWriteChecks();
    }
  });

  it("creates a linked invitee straight from create-player", async () => {
    const userId = await register("erin@example.com");

    await container
      .get<ICreatePlayerUseCase>(TYPES.CreatePlayerUseCase)
      .execute({
        teamId,
        data: { name: "Erin", email: "Erin@example.com" },
        userId: ownerUserId,
      });

    const created = (await roster(teamId)).find((p) => p.name === "Erin");
    expect(created).toMatchObject({ status: PlayerStatus.INVITED, userId });
    expect(created).not.toHaveProperty("email");
  });
});

describe("signing up reaches the invitations waiting for that address", () => {
  let teamId: string;
  const ownerUserId = "0".repeat(24);

  const inviteUnregistered = async (name: string, email: string) => {
    const seat = await container
      .get<ICreatePlayerUseCase>(TYPES.CreatePlayerUseCase)
      .execute({ teamId, data: { name }, userId: ownerUserId });
    await container
      .get<ICreateInvitationUseCase>(TYPES.CreateInvitationUseCase)
      .execute({
        playerId: seat.id,
        email,
        role: PlayerRole.MEMBER,
        userId: ownerUserId,
      });
  };

  beforeEach(async () => {
    useFakeAuth();
    const team = await container
      .get<ITeamRepository>(TYPES.TeamRepository)
      .create({ name: "Signup Team", lineups: [] } as Parameters<
        ITeamRepository["create"]
      >[0]);
    teamId = team.id;
    const owner = await players().create({
      name: "Owner",
      status: PlayerStatus.JOINED,
      teamId,
      userId: ownerUserId,
      role: PlayerRole.ADMIN,
    });
    await container
      .get<ITeamRepository>(TYPES.TeamRepository)
      .update(teamId, { ownerPlayerId: owner.id });
  });

  it("links an invitation stored lowercased to an account created in mixed case", async () => {
    await inviteUnregistered("Bob", "bob@example.com");
    const userId = oid();

    await handleUserCreated({ id: userId, email: "Bob@Example.com" });

    const mine = await players().findByUserId(userId);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({
      name: "Bob",
      status: PlayerStatus.INVITED,
      role: PlayerRole.MEMBER,
    });
    expect(mine[0]).not.toHaveProperty("email");
  });

  it("leaves an invitation to a different address alone", async () => {
    await inviteUnregistered("Bob", "bob@example.com");
    const userId = oid();

    await handleUserCreated({ id: userId, email: "bobby@example.com" });

    expect(await players().findByUserId(userId)).toEqual([]);
    expect((await roster(teamId)).find((p) => p.name === "Bob")).toMatchObject({
      email: "bob@example.com",
    });
  });
});
