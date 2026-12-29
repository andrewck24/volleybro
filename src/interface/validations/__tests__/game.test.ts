import { EntryType, MatchCategory } from "@/entities/game";
import {
  CreateGameSchema,
  CreateSetSchema,
  RecordEntriesSchema,
  SetIndexQuerySchema,
} from "../game";

const OID = "507f1f77bcf86cd799439011";

const gameBody = () => ({
  info: {
    category: MatchCategory.SENIOR,
    format: { maxSets: 5, targetScore: 25, decidingSetTargetScore: 15 },
  },
  teams: {
    home: { id: OID, name: "Home", players: [] },
    away: { name: "Away" },
  },
});

const rally = () => ({
  type: EntryType.RALLY,
  id: "r1",
  seq: 0,
  at: "2026-03-01T10:00:00.000Z",
  home: { action: "attack-point", gamePlayerId: OID },
  away: { action: "block-fault" },
});

const lineup = () => ({
  options: {
    liberoReplaceMode: 0 as const,
    liberoReplacePosition: "" as const,
  },
  starting: [],
  liberos: [],
  substitutes: [],
});

describe("CreateGameSchema", () => {
  it("accepts an away team carrying only a name", () => {
    expect(() => CreateGameSchema.parse(gameBody())).not.toThrow();
  });

  it("accepts the unnamed opponent the new-game form submits by default", () => {
    const body = gameBody();
    body.teams.away.name = "";
    expect(() => CreateGameSchema.parse(body)).not.toThrow();
  });

  it("requires a roster on home but not on away", () => {
    const body = gameBody();
    delete (body.teams.home as { players?: unknown }).players;
    expect(() => CreateGameSchema.parse(body)).toThrow();
  });

  it("keeps rejecting undeclared fields on the derived away schema", () => {
    const body = gameBody();
    (body.teams.away as Record<string, unknown>).coach = "someone";
    expect(() => CreateGameSchema.parse(body)).toThrow();
  });

  it("rejects a home id that is not an ObjectId", () => {
    const body = gameBody();
    body.teams.home.id = "not-an-id";
    expect(() => CreateGameSchema.parse(body)).toThrow();
  });

  it("rejects an undeclared field nested inside info", () => {
    const body = gameBody();
    (body.info as Record<string, unknown>).weather = { temperature: 25 };
    expect(() => CreateGameSchema.parse(body)).toThrow();
  });

  it("rejects a number sent as a string instead of coercing it", () => {
    const body = gameBody();
    body.info.format.maxSets = "5" as unknown as number;
    expect(() => CreateGameSchema.parse(body)).toThrow();
  });

  it("turns an ISO date string into a Date", () => {
    const body = gameBody();
    (body.info as Record<string, unknown>).time = {
      date: "2026-01-01T00:00:00.000Z",
    };
    const parsed = CreateGameSchema.parse(body);
    expect(parsed.info.time?.date).toBeInstanceOf(Date);
  });
});

describe("RecordEntriesSchema", () => {
  it.each<[string, Record<string, unknown>]>([
    [
      "an empty player id",
      { home: { action: "attack-point", gamePlayerId: "" } },
    ],
    [
      "a player id that is not an ObjectId",
      { home: { action: "attack-point", gamePlayerId: "nope" } },
    ],
    ["a null side", { away: null }],
    ["a stored score", { score: { home: 1, away: 0 } }],
    ["a stored winner", { win: true }],
  ])("rejects a rally with %s", (_label, overrides) => {
    expect(() =>
      RecordEntriesSchema.parse([{ ...rally(), ...overrides }]),
    ).toThrow();
  });

  it("takes a rally of one side", () => {
    const { home: _home, ...opponentFault } = rally();

    expect(RecordEntriesSchema.parse([opponentFault])).toEqual([
      {
        type: EntryType.RALLY,
        id: "r1",
        seq: 0,
        at: new Date("2026-03-01T10:00:00.000Z"),
        away: { action: "block-fault" },
      },
    ]);
  });

  it("rejects a time that is not an ISO 8601 instant", () => {
    const r = { ...rally(), at: "yesterday" };
    expect(() => RecordEntriesSchema.parse([r])).toThrow();
  });

  it("rejects a body that is not an array", () => {
    expect(() => RecordEntriesSchema.parse({})).toThrow();
  });
});

describe("CreateSetSchema", () => {
  it("rejects an empty string where a lineup player id belongs", () => {
    const body = {
      lineup: { ...lineup(), starting: [{ gamePlayerId: "" }] },
      options: { serve: "home" as const },
      targetScore: 25,
    };
    expect(() => CreateSetSchema.parse(body)).toThrow();
  });

  it("rejects an undeclared field nested inside a lineup player", () => {
    const body = {
      lineup: { ...lineup(), starting: [{ gamePlayerId: OID, extra: true }] },
      options: { serve: "home" as const },
      targetScore: 25,
    };
    expect(() => CreateSetSchema.parse(body)).toThrow();
  });
});

describe("RecordEntriesSchema substitutions", () => {
  const substitution = () => ({
    type: EntryType.SUBSTITUTION,
    id: "s1",
    seq: 0,
    at: "2026-03-01T10:00:00.000Z",
    team: "home",
    players: { in: OID, out: OID },
  });

  it("takes a substitution beside a rally", () => {
    expect(() =>
      RecordEntriesSchema.parse([rally(), substitution()]),
    ).not.toThrow();
  });

  it.each([
    ["in", { in: "", out: OID }],
    ["out", { in: OID, out: "" }],
  ])("rejects an empty string for the player who goes %s", (_, players) => {
    const body = { ...substitution(), players };
    expect(() => RecordEntriesSchema.parse([body])).toThrow();
  });

  it("rejects an entry whose type it does not record", () => {
    const body = { ...substitution(), type: EntryType.TIMEOUT };
    expect(() => RecordEntriesSchema.parse([body])).toThrow();
  });
});

describe("SetIndexQuerySchema", () => {
  it.each(["-1", "100"])("rejects set index %s", (si) => {
    expect(SetIndexQuerySchema.safeParse({ si }).success).toBe(false);
  });

  it.each([
    [{ si: "99" }, 99],
    [{}, 0],
  ])("parses %o as set index %o", (query, si) => {
    expect(SetIndexQuerySchema.parse(query)).toEqual({ si });
  });
});
