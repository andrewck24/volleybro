import { EntryType, type SetLineup } from "@/entities/game";
import { Position } from "@/entities/team";
import { PUT as recordEntries } from "@/app/api/games/[gameId]/sets/entries/route";
import {
  POST as createSet,
  PUT as updateSet,
} from "@/app/api/games/[gameId]/sets/route";
import { useFakeAuth } from "../support/auth";
import { callRoute } from "../support/request";
import { lineupFor, seedGame, type SeededGame } from "../support/seed";
import { GameRepositoryImpl } from "@/infrastructure/db/repositories";

const options = { serve: "home", time: { start: "10:00", end: "" } };

describe("PUT /api/games/:id/sets", () => {
  let seeded: SeededGame;

  beforeEach(async () => {
    useFakeAuth();
    seeded = await seedGame();
  });

  const repo = () => new GameRepositoryImpl();

  it("persists an edited lineup, not just the options", async () => {
    await callRoute(createSet, {
      gameId: seeded.gameId,
      method: "POST",
      query: { si: 0 },
      body: { lineup: seeded.lineup, options, targetScore: 25 },
    });

    const editedLineup = structuredClone(seeded.lineup);
    editedLineup.starting[5]!.position = Position.OH;

    const res = await callRoute(updateSet, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: 0 },
      body: { lineup: editedLineup, options },
    });
    expect(res.status).toBe(200);

    const after = await repo().findById(seeded.gameId);
    expect(after!.sets[0]!.startingLineups.home.starting[5]!.position).toBe(
      Position.OH,
    );
    expect(after!.sets[0]!.lineups.home.starting[5]!.position).toBe(
      Position.OH,
    );
  });

  describe("once a substitution is recorded", () => {
    let benchId: string;
    let withBench: SetLineup;

    beforeEach(async () => {
      seeded = await seedGame({ playerCount: 7 });
      benchId = seeded.playerIds[6]!;
      withBench = {
        ...lineupFor(seeded.playerIds),
        substitutes: [{ gamePlayerId: benchId, position: Position.OH }],
      };
      await callRoute(createSet, {
        gameId: seeded.gameId,
        method: "POST",
        query: { si: 0 },
        body: { lineup: withBench, options, targetScore: 25 },
      });
      const sub = await callRoute(recordEntries, {
        gameId: seeded.gameId,
        method: "PUT",
        query: { si: 0 },
        body: [
          {
            type: EntryType.SUBSTITUTION,
            id: "entry-sub-1",
            seq: 0,
            at: "2026-03-01T10:01:00.000Z",
            team: "home",
            players: { in: benchId, out: seeded.playerIds[0] },
          },
        ],
      });
      expect(sub.status).toBe(200);
    });

    it("recomputes the current lineup from an edited starting lineup", async () => {
      const edited = structuredClone(withBench);
      edited.starting[5]!.position = Position.OP;

      const res = await callRoute(updateSet, {
        gameId: seeded.gameId,
        method: "PUT",
        query: { si: 0 },
        body: { lineup: edited, options },
      });

      expect(res.status).toBe(200);
      const [set] = (await repo().findById(seeded.gameId))!.sets;
      expect(set!.lineups.home.starting[0]).toMatchObject({
        gamePlayerId: benchId,
        sub: { gamePlayerId: seeded.playerIds[0], entryIndex: { in: 0 } },
      });
      expect(set!.lineups.home.starting[5]!.position).toBe(Position.OP);
    });

    it("rejects a starting lineup that invalidates a substitution and changes nothing", async () => {
      const edited = structuredClone(withBench);
      edited.starting[0] = {
        gamePlayerId: seeded.playerIds[1]!,
        position: Position.OH,
      };
      edited.starting[1] = {
        gamePlayerId: seeded.playerIds[0]!,
        position: Position.MB,
      };
      edited.starting[2] = { gamePlayerId: benchId, position: Position.OP };
      edited.substitutes = [
        { gamePlayerId: seeded.playerIds[2]!, position: Position.OP },
      ];
      const before = (await repo().findById(seeded.gameId))!.sets[0]!;

      const res = await callRoute(updateSet, {
        gameId: seeded.gameId,
        method: "PUT",
        query: { si: 0 },
        body: { lineup: edited, options },
      });

      expect(res.status).toBe(400);
      const after = (await repo().findById(seeded.gameId))!.sets[0]!;
      expect(after.startingLineups).toEqual(before.startingLineups);
      expect(after.lineups).toEqual(before.lineups);
    });
  });
});
