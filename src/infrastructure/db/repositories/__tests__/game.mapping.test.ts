import { MoveType, Side, type Game } from "@/entities/game";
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
import { byScore } from "@test/support/fixtures/results";
import { Types } from "mongoose";

const playerHexId = "64b000000000000000000001";
const inHexId = "64b000000000000000000002";
const teamHexId = "64b0000000000000000000aa";

describe("game document mapping", () => {
  it("toGame exposes a snapshot's player id as id, not playerId", () => {
    const stored = {
      _id: new Types.ObjectId(),
      teamId: new Types.ObjectId(teamHexId),
      win: false,
      teams: {
        home: {
          name: "Home",
          players: [
            {
              playerId: new Types.ObjectId(playerHexId),
              name: "P1",
              number: 1,
            },
          ],
          staffs: [],
        },
        away: { name: "Away", players: [], staffs: [] },
      },
      sets: [],
    } as unknown as RawGame;

    const game = toGame(stored);

    expect(game.teamId).toBe(teamHexId);
    const [snapshot] = game.teams.home.players ?? [];
    expect(snapshot).toMatchObject({ id: playerHexId, name: "P1" });
    expect(snapshot).not.toHaveProperty("playerId");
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

  it("toGameDoc stores client ids as playerId and drops the entity id", () => {
    const domainGame = {
      id: "ignored",
      win: false,
      teamId: teamHexId,
      teams: {
        home: {
          id: teamHexId,
          name: "Home",
          players: [{ id: playerHexId, name: "P1", number: 1 }],
          staffs: [],
        },
        away: { id: teamHexId, name: "Away", players: [], staffs: [] },
      },
      sets: [
        {
          win: null,
          startingLineups: { home: { starting: [] } },
          lineups: {
            home: {
              options: { liberoReplaceMode: 0, liberoReplacePosition: "" },
              starting: [{ id: playerHexId, position: "OH" }, { id: null }],
              liberos: [],
              substitutes: [],
            },
          },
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
              team: Side.HOME,
              players: { in: inHexId, out: "" },
            }),
          ],
        },
      ],
    } as unknown as Game;

    const doc = toGameDoc(domainGame) as unknown as {
      id?: string;
      teams: { home: { players: Record<string, unknown>[] } };
      sets: {
        lineups: { home: { starting: Record<string, unknown>[] } };
        entries: unknown[];
      }[];
    };

    expect(doc.id).toBeUndefined();
    const [player] = doc.teams.home.players;
    expect(player).toMatchObject({ playerId: playerHexId, name: "P1" });
    expect(player).not.toHaveProperty("id");

    const { starting } = doc.sets[0]!.lineups.home;
    expect(starting[0]!.playerId).toBe(playerHexId);
    expect(starting[1]!.playerId).toBeNull();

    const [rally, substitution] = doc.sets[0]!.entries as [
      { home: { player: Record<string, unknown> } },
      { players: { in: string | null; out: string | null } },
    ];
    expect(rally.home.player).toEqual({ playerId: playerHexId, zone: 4 });
    expect(substitution.players).toEqual({ in: inHexId, out: null });
  });

  it.each([
    ["a result saved only as win", { win: false }, "away"],
    ["no result at all", {}, undefined],
    [
      "a result saved over an older win",
      { result: null, win: true },
      undefined,
    ],
  ])("toGame reads %s", (_label, stored, winner) => {
    const game = toGame({
      _id: new Types.ObjectId(),
      teamId: new Types.ObjectId(),
      ...stored,
    });

    expect(game.result?.winner).toBe(winner);
    expect(game).not.toHaveProperty("win");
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

  it("reads the result of a set stored before results from its win", () => {
    const set = (win: boolean | null) => ({
      win,
      startingLineups: { home: {} },
      entries: [],
    });
    const stored = {
      _id: new Types.ObjectId(),
      teamId: new Types.ObjectId(teamHexId),
      sets: [set(true), set(false), set(null)],
    } as unknown as RawGame;

    expect(toGame(stored).sets.map(({ result }) => result)).toEqual([
      byScore(true),
      byScore(false),
      null,
    ]);
  });
});
