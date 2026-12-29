import { MoveType, type Game } from "@/entities/game";
import {
  createRecordedRally,
  createRecordedSubstitution,
  FIXTURE_RECORDER_ID,
} from "@test/support/fixtures/entries";
import {
  toGame,
  toGameDoc,
  type RawGame,
} from "@/infrastructure/db/repositories/game.mapping.mongo";
import { Types } from "mongoose";

const playerHexId = "64b000000000000000000001";
const inHexId = "64b000000000000000000002";
const teamHexId = "64b0000000000000000000aa";

describe("game document mapping", () => {
  it("toGame reads a match player with and without a link to a team player", () => {
    const stored = {
      _id: new Types.ObjectId(),
      teamId: new Types.ObjectId(teamHexId),
      teams: {
        home: {
          name: "Home",
          players: [
            {
              id: new Types.ObjectId(inHexId),
              playerId: new Types.ObjectId(playerHexId),
              name: "P1",
              number: 1,
            },
            { id: new Types.ObjectId(teamHexId), number: 2 },
          ],
          staffs: [],
        },
        away: { name: "Away", players: [], staffs: [] },
      },
      sets: [],
    } as unknown as RawGame;

    const game = toGame(stored);

    expect(game.teamId).toBe(teamHexId);
    expect(game.teams.home.players).toStrictEqual([
      { id: inHexId, playerId: playerHexId, name: "P1", number: 1 },
      { id: teamHexId, number: 2 },
    ]);
  });

  it("does not expose a Mongoose subdocument id in the client lineup", () => {
    const stored = {
      _id: new Types.ObjectId(),
      teamId: new Types.ObjectId(teamHexId),
      teams: {
        home: {
          name: "Home",
          players: [],
          staffs: [],
          lineup: {
            _id: new Types.ObjectId(),
            options: {},
            starting: [],
            liberos: [],
            substitutes: [],
          },
        },
        away: { name: "Away", players: [], staffs: [] },
      },
      sets: [],
    } as unknown as RawGame;

    expect(toGame(stored).teams.home.lineup).not.toHaveProperty("_id");
  });

  it("toGameDoc stores a missing player as null and drops the entity id", () => {
    const domainGame = {
      id: "ignored",
      result: null,
      teamId: teamHexId,
      teams: {
        home: {
          id: teamHexId,
          name: "Home",
          players: [],
          staffs: [],
        },
        away: { id: teamHexId, name: "Away", players: [], staffs: [] },
      },
      sets: [
        {
          result: null,
          entries: [
            createRecordedRally({
              home: {
                score: 1,
                type: MoveType.ATTACK,
                num: 1,
                player: { id: playerHexId, zone: 4 },
              },
              away: { score: 0, type: MoveType.ATTACK, num: 1 },
            }),
            createRecordedSubstitution({
              team: "home",
              players: { in: inHexId, out: "" },
            }),
          ],
        },
      ],
    } as unknown as Game;

    const doc = toGameDoc(domainGame) as unknown as {
      id?: string;
      sets: { entries: unknown[] }[];
    };

    expect(doc.id).toBeUndefined();
    const [rally, substitution] = doc.sets[0]!.entries as [
      { home: { player: Record<string, unknown> } },
      { players: { in: string | null; out: string | null } },
    ];
    expect(rally.home.player).toEqual({ playerId: playerHexId, zone: 4 });
    expect(substitution.players).toEqual({ in: inHexId, out: null });
  });

  it("reads a set or a match without a stored result as in progress", () => {
    const game = toGame({
      _id: new Types.ObjectId(),
      teamId: new Types.ObjectId(teamHexId),
      sets: [{ startingLineups: { home: {} }, entries: [] }],
    } as unknown as RawGame);

    expect(game.result).toBeNull();
    expect(game.sets[0]!.result).toBeNull();
  });

  describe("an entry's recorder on read", () => {
    const storedGame = (entry: Record<string, unknown>) =>
      ({
        _id: new Types.ObjectId(),
        teamId: new Types.ObjectId(teamHexId),
        teams: {},
        sets: [{ startingLineups: { home: {} }, entries: [entry] }],
      }) as unknown as RawGame;

    const storedRally = () => ({
      ...createRecordedRally(),
      recordedBy: new Types.ObjectId(FIXTURE_RECORDER_ID),
    });

    it("exposes the recorder as a string id and keeps the time", () => {
      const [entry] = toGame(storedGame(storedRally())).sets[0]!.entries;

      expect(entry!.recordedBy).toBe(FIXTURE_RECORDER_ID);
      expect(entry!.recordedAt).toEqual(createRecordedRally().recordedAt);
    });

    it("rejects a set stored without starting lineups", () => {
      const stored = storedGame(storedRally());
      delete (stored.sets![0] as Record<string, unknown>).startingLineups;

      expect(() => toGame(stored)).toThrow(
        expect.objectContaining({ httpStatus: 400 }),
      );
    });

    it.each(["recordedBy", "recordedAt"])(
      "rejects an entry stored without %s",
      (field) => {
        const entry: Record<string, unknown> = storedRally();
        delete entry[field];

        expect(() => toGame(storedGame(entry))).toThrow(
          expect.objectContaining({ httpStatus: 400 }),
        );
      },
    );
  });
});
