import { GameReason, ValidationError } from "@/entities/errors";
import {
  lineupAtEntry,
  rowOfCourtPosition,
  substituteIdsAtEntry,
  validateLineupPlayers,
} from "@/entities/game";
import { Position as TeamPosition, type Lineup } from "@/entities/team";
import { Position } from "@/entities/player";
import {
  createLineupGame,
  homeRally,
  type Swap,
} from "@test/support/fixtures/lineup-game";

const lineup = (overrides: Partial<Lineup> = {}): Lineup => ({
  options: { liberoReplaceMode: 0, liberoReplacePosition: TeamPosition.NONE },
  starting: [],
  liberos: [],
  substitutes: [],
  ...overrides,
});

describe("validateLineupPlayers", () => {
  const roster = ["a", "b", "c"].map((id) => ({ id }));

  it("passes when every referenced id is on the roster", () => {
    expect(() =>
      validateLineupPlayers(
        lineup({
          starting: [{ id: "a" }, { id: "b" }],
          liberos: [{ id: "c" }],
        }),
        roster,
      ),
    ).not.toThrow();
  });

  it("reports a stale lineup rather than a correctable field", () => {
    expect(() =>
      validateLineupPlayers(lineup({ starting: [{ id: "ghost" }] }), roster),
    ).toThrow(
      expect.objectContaining({
        reason: GameReason.STALE_LINEUP,
        details: undefined,
      }),
    );
  });

  it.each(["liberos", "substitutes"] as const)(
    "refuses an unknown id among the %s",
    (list) => {
      expect(() =>
        validateLineupPlayers(lineup({ [list]: [{ id: "ghost" }] }), roster),
      ).toThrow(ValidationError);
    },
  );

  it("validates nested sub ids", () => {
    expect(() =>
      validateLineupPlayers(
        lineup({
          starting: [{ id: "a", sub: { id: "ghost", entryIndex: {} } }],
        }),
        roster,
      ),
    ).toThrow(ValidationError);
  });

  it("skips null references (empty slots / unassigned subs)", () => {
    expect(() =>
      validateLineupPlayers(
        lineup({
          starting: [{ id: "a", sub: { id: null, entryIndex: {} } }],
          substitutes: [{ id: null }],
        }),
        roster,
      ),
    ).not.toThrow();
  });
});

const setOf = (options: Parameters<typeof createLineupGame>[0]) =>
  createLineupGame(options).sets[0]!;

const rallies = (wins: boolean[]) =>
  wins.map((win, seq) => homeRally(win, seq));

const ids = (players: { gamePlayerId: string | null }[]) =>
  players.map((p) => p.gamePlayerId);

const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
};

const sevenSideOuts = rallies(
  Array.from({ length: 13 }, (_, i) => i % 2 === 0),
);

describe("lineupAtEntry", () => {
  it("keeps rotating after the starters have gone all the way round", () => {
    const set = setOf({ serve: "away", entries: sevenSideOuts });

    const { starting } = lineupAtEntry(set, set.entries.length, true);

    expect(ids(starting)).toEqual(["p2", "p3", "p4", "p5", "p6", "p1"]);
  });

  it("swaps the libero for whoever took over the back-row position", () => {
    const set = setOf({
      liberoReplacePosition: Position.MB,
      swaps: [[0, "s1", "p5"]],
    });

    const { starting, liberos } = lineupAtEntry(set, 1, true);

    expect(ids(starting)).toEqual(["p1", "p2", "p3", "p4", "l1", "p6"]);
    expect(ids(liberos)).toEqual(["s1"]);
  });

  it("swaps the libero into courtPosition 1 only while the home side receives", () => {
    const set = setOf({ liberoReplacePosition: Position.MB });

    const { starting } = lineupAtEntry(set, 0, false);

    expect(ids(starting)).toEqual(["l1", "p2", "p3", "p4", "p5", "p6"]);
  });

  it.each([
    ["serves", true],
    ["receives", false],
  ])(
    "replaces nobody in manual mode while the home side %s",
    (_side, isServing) => {
      const set = setOf({
        liberoReplaceMode: 0,
        liberoReplacePosition: Position.MB,
      });

      const { starting, liberos } = lineupAtEntry(set, 0, isServing);

      expect(ids(starting)).toEqual(["p1", "p2", "p3", "p4", "p5", "p6"]);
      expect(ids(liberos)).toEqual(["l1"]);
    },
  );

  it("keeps replacing automatically for a team with two liberos", () => {
    const set = setOf({
      liberoReplaceMode: 2,
      liberoReplacePosition: Position.MB,
      liberos: [
        { gamePlayerId: "l1", position: Position.L },
        { gamePlayerId: "s2", position: Position.L },
      ],
    });

    const { starting, liberos } = lineupAtEntry(set, 0, true);

    expect(ids(starting)).toEqual(["p1", "p2", "p3", "p4", "l1", "p6"]);
    expect(ids(liberos)).toEqual(["p5", "s2"]);
  });

  const cameOn: Swap[] = [[12, "s1", "p2"]];
  const wentBack: Swap[] = [
    [11, "s1", "p2"],
    [12, "p2", "s1"],
  ];

  it.each([
    ["the entry where the substitute came on", cameOn, 2, "p2"],
    ["the entry after the substitute came on", cameOn, 3, "s1"],
    ["the entry where the starter came back", wentBack, 2, "s1"],
    ["the entry after the starter came back", wentBack, 3, "p2"],
  ])("shows who was on court at %s", (_when, swaps, entryIndex, playerId) => {
    const set = setOf({
      entries: [10, 11, 12, 13].map((seq) => homeRally(true, seq)),
      swaps,
    });

    const { starting } = lineupAtEntry(set, entryIndex, true);

    expect(starting[1]!.gamePlayerId).toBe(playerId);
  });

  it("applies rotation, the libero and later substitutions to an earlier entry without changing the set", () => {
    const set = deepFreeze(
      setOf({
        liberoReplacePosition: Position.MB,
        entries: rallies([false, true, true, true]),
        swaps: [[3, "s1", "p2"]],
      }),
    );

    const { starting, liberos } = lineupAtEntry(set, 2, true);

    expect(ids(starting)).toEqual(["p2", "p3", "p4", "p5", "p6", "l1"]);
    expect(ids(liberos)).toEqual(["p1"]);
  });
});

describe("substituteIdsAtEntry", () => {
  const replaced: Swap[] = [[2, "s1", "p2"]];

  it.each([
    ["while recording, only the starter they replaced", "s1", 4, ["p2"]],
    ["before they came on, the bench and themselves", "s1", 1, ["s2", "s1"]],
    ["after they came on, only the starter", "s1", 3, ["p2"]],
  ])("offers a replacement %s", (_when, playerId, entryIndex, expected) => {
    const set = setOf({
      entries: rallies([true, true, true, true]),
      swaps: replaced,
    });

    expect(substituteIdsAtEntry(set, entryIndex, playerId)).toEqual(expected);
  });

  it.each([
    ["while recording", 4],
    ["while editing", 3],
  ])(
    "offers nobody for a player whose substitution is used up %s",
    (_when, entryIndex) => {
      const set = setOf({
        entries: rallies([true, true, true, true]),
        swaps: [
          [1, "s1", "p2"],
          [2, "p2", "s1"],
        ],
      });

      expect(substituteIdsAtEntry(set, entryIndex, "p2")).toEqual([]);
    },
  );

  it("offers a starter the bench players who have not been used", () => {
    const set = setOf({ swaps: replaced });

    expect(substituteIdsAtEntry(set, 0, "p1")).toEqual(["s2"]);
  });
});

describe("rowOfCourtPosition", () => {
  it.each([
    [1, "back"],
    [2, "front"],
    [3, "front"],
    [4, "front"],
    [5, "back"],
    [6, "back"],
  ])("places courtPosition %i in the %s row", (courtPosition, row) => {
    expect(rowOfCourtPosition(courtPosition)).toBe(row);
  });
});
