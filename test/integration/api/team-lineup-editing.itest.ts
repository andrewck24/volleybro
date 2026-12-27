import type { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import type { ITeamRepository } from "@/applications/repositories/team.repository.interface";
import { PATCH as saveLineups } from "@/app/api/teams/[teamId]/lineups/route";
import { PlayerRole, PlayerStatus } from "@/entities/player";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { NextRequest } from "next/server";
import { useFakeAuth } from "../support/auth";
import { lineupFor, oid } from "../support/seed";

vi.mock("@/infrastructure/auth/auth", () => ({
  auth: {
    api: { getSession: async () => ({ user: { id: "0".repeat(24) } }) },
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const repo = () => container.get<ITeamRepository>(TYPES.TeamRepository);

const save = async (teamId: string, lineups: unknown) => {
  const req = new NextRequest(`http://localhost/api/teams/${teamId}/lineups`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(lineups),
  });
  const res = await saveLineups(req, {
    params: Promise.resolve({ teamId }),
  });
  return { status: res.status, json: await res.json() };
};

describe("PATCH /api/teams/:id/lineups", () => {
  let teamId: string;
  let playerIds: string[];

  beforeEach(async () => {
    useFakeAuth();
    const team = await repo().create({
      name: "Editing Team",
      lineups: [],
    });
    teamId = team.id;
    const players = container.get<IPlayerRepository>(TYPES.PlayerRepository);
    const roster = await Promise.all([
      players.create({
        teamId,
        name: "Joined player",
        status: PlayerStatus.JOINED,
        role: PlayerRole.MEMBER,
        userId: oid(),
      }),
      players.create({
        teamId,
        name: "Invited player",
        status: PlayerStatus.INVITED,
        role: PlayerRole.MEMBER,
        email: "invited@example.com",
      }),
      ...Array.from({ length: 5 }, (_, index) =>
        players.create({
          teamId,
          name: `Unlinked player ${index + 1}`,
          status: PlayerStatus.NONE,
        }),
      ),
    ]);
    playerIds = roster.map(({ id }) => id);
    const template = lineupFor([]);
    template.starting = [{ id: null }];
    await repo().updateLineups(teamId, [lineupFor(playerIds), template]);
  });

  it("saves a lineup the editor loaded from the API and sent straight back", async () => {
    const loaded = (await repo().findById(teamId))!.lineups;

    const res = await save(teamId, JSON.parse(JSON.stringify(loaded)));

    expect(res.status).toBe(200);
    expect(res.json).toEqual(JSON.parse(JSON.stringify(loaded)));
  });

  it("rejects the entire save when a later lineup names a player outside the roster", async () => {
    const saved = (await repo().findById(teamId))!.lineups;
    const res = await save(teamId, [
      { ...saved[0], substitutes: [{ id: playerIds[6] }] },
      lineupFor([oid()]),
    ]);

    expect(res.status).toBe(400);
    expect((await repo().findById(teamId))!.lineups).toEqual(saved);
  });

  it("saves a substitute added to that loaded lineup", async () => {
    const loaded = JSON.parse(
      JSON.stringify((await repo().findById(teamId))!.lineups),
    );
    loaded[0].substitutes.push({ id: playerIds[6] });

    const res = await save(teamId, loaded);

    expect(res.status).toBe(200);
    const saved = await repo().findById(teamId);
    expect(saved!.lineups[0]!.substitutes).toEqual([{ id: playerIds[6] }]);
  });
});
