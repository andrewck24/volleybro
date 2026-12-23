import { CommonReason, GameReason, ValidationError } from "@/entities/errors";
import {
  EntryType,
  MoveType,
  type Player,
  PlayerStatsClass,
  SET_ALLOWANCES,
  Side,
  TeamStatsClass,
  assertSetCanBeAdded,
  assertSetCountAllowed,
  deriveServingStatus,
  deriveGameResults,
  deriveSetPhase,
  deriveSetStats,
  deriveSetsWon,
  newSetTargetScore,
  getPreviousRally,
  isMatchEndedEarly,
  isSetEndedEarly,
  type ScoredSet,
  validateLineupPlayers,
} from "@/entities/game";
import { Position, type Lineup } from "@/entities/team";

type PlayerStatsMoveType = Exclude<MoveType, MoveType.UNFORCED>;

const byScore = <T extends "home" | "away">(winner: T) => ({
  winner,
  endedBy: "score" as const,
});

const player = (id: string | null): Player => ({
  id: id as string,
  name: "P",
  number: 1,
});

const lineup = (overrides: Partial<Lineup> = {}): Lineup => ({
  options: { liberoReplaceMode: 0, liberoReplacePosition: Position.NONE },
  starting: [],
  liberos: [],
  substitutes: [],
  ...overrides,
});

describe("PlayerStatsClass", () => {
  let stats: PlayerStatsClass;

  beforeEach(() => {
    stats = new PlayerStatsClass();
  });

  it("should initialize with zero values", () => {
    const moveTypes: PlayerStatsMoveType[] = [
      MoveType.SERVING,
      MoveType.BLOCKING,
      MoveType.ATTACK,
      MoveType.RECEPTION,
      MoveType.DEFENSE,
      MoveType.SETTING,
    ];

    moveTypes.forEach((moveType) => {
      expect(stats[moveType]).toEqual({
        success: 0,
        error: 0,
      });
    });
  });
});

describe("TeamStatsClass", () => {
  let stats: TeamStatsClass;

  beforeEach(() => {
    stats = new TeamStatsClass();
  });

  it("should initialize with zero stats values", () => {
    const moveTypes = [
      MoveType.SERVING,
      MoveType.BLOCKING,
      MoveType.ATTACK,
      MoveType.RECEPTION,
      MoveType.DEFENSE,
      MoveType.SETTING,
      MoveType.UNFORCED,
    ];

    moveTypes.forEach((moveType) => {
      expect(stats[moveType]).toEqual({
        success: 0,
        error: 0,
      });
    });
  });

  it("should initialize game stats with correct values", () => {
    expect(stats.rotation).toBe(0);
    expect(stats.timeout).toBe(2);
    expect(stats.substitution).toBe(6);
    expect(stats.challenge).toBe(2);
  });
});

describe("validateLineupPlayers", () => {
  const roster = [player("a"), player("b"), player("c")];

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

  it("throws ValidationError when a referenced id is not on the roster", () => {
    expect(() =>
      validateLineupPlayers(
        lineup({ starting: [{ id: "a" }, { id: "ghost" }] }),
        roster,
      ),
    ).toThrow(ValidationError);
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

  it('never lets the literal "null" reference a null roster id', () => {
    const rosterWithNullId = [player("a"), player(null)];
    expect(() =>
      validateLineupPlayers(
        lineup({ starting: [{ id: "a" }, { id: "null" }] }),
        rosterWithNullId,
      ),
    ).toThrow(ValidationError);
  });
});

describe("set derivation", () => {
  const rally = (
    win: boolean,
    homeScore: number,
    awayScore: number,
    scorerId?: string,
    type: MoveType = MoveType.ATTACK,
  ) => ({
    type: EntryType.RALLY,
    win,
    home: {
      score: homeScore,
      type,
      ...(scorerId ? { player: { id: scorerId } } : {}),
    },
    away: { score: awayScore, type: MoveType.DEFENSE },
  });

  const set = { options: { serve: "home" as const } };

  describe("getPreviousRally", () => {
    it("skips non-rally entries when looking back", () => {
      const entries = [
        rally(true, 1, 0),
        { type: EntryType.SUBSTITUTION, team: Side.HOME },
      ];
      expect(getPreviousRally(entries, 2)?.home.score).toBe(1);
    });

    it("returns null before the first entry", () => {
      expect(getPreviousRally([rally(true, 1, 0)], 0)).toBeNull();
    });
  });

  describe("deriveServingStatus", () => {
    it("falls back to the set's serve option with no rally yet", () => {
      expect(deriveServingStatus({ ...set, entries: [] }, 0)).toBe(true);
      expect(
        deriveServingStatus({ options: { serve: "away" }, entries: [] }, 0),
      ).toBe(false);
    });

    it("gives serve to whoever won the previous rally", () => {
      const entries = [rally(false, 0, 1)];
      expect(deriveServingStatus({ ...set, entries }, 1)).toBe(false);
    });
  });

  describe("newSetTargetScore", () => {
    const bestOf = (setCount: number) => ({
      setCount,
      targetScore: 21,
      decidingSetPoints: 15,
    });

    it.each([
      ["the match default before the last set", 5, 3, 21],
      ["the deciding-set target for the last set", 5, 4, 15],
      ["the match default for a single set", 1, 0, 21],
      ["the match default beyond the set count", 3, 3, 21],
    ])("uses %s", (_label, setCount, setIndex, target) => {
      expect(newSetTargetScore(bestOf(setCount), setIndex)).toBe(target);
    });

    it("uses 25 for a match that stores no default", () => {
      expect(newSetTargetScore({ setCount: 3, decidingSetPoints: 15 }, 0)).toBe(
        25,
      );
    });
  });

  describe("deriveSetPhase", () => {
    it("treats an existing set with no entries as in progress", () => {
      expect(
        deriveSetPhase({ targetScore: 25, entries: [] }, 0).isSetInProgress,
      ).toBe(true);
    });

    it("treats a set that was never created as not in progress", () => {
      expect(deriveSetPhase(undefined, 0).isSetInProgress).toBe(false);
    });

    it("reports set point at 24 with a lead", () => {
      expect(
        deriveSetPhase({ targetScore: 25, entries: [rally(true, 24, 20)] }, 1),
      ).toEqual({
        isSetInProgress: true,
        isSetPoint: true,
      });
    });

    it("ends the set at 25 with a two point lead", () => {
      expect(
        deriveSetPhase({ targetScore: 25, entries: [rally(true, 25, 20)] }, 1),
      ).toEqual({
        isSetInProgress: false,
        isSetPoint: false,
      });
    });

    it("keeps a deuce going", () => {
      expect(
        deriveSetPhase({ targetScore: 25, entries: [rally(true, 25, 24)] }, 1),
      ).toEqual({
        isSetInProgress: true,
        isSetPoint: true,
      });
    });

    it("ends the set at a lower target", () => {
      expect(
        deriveSetPhase({ targetScore: 15, entries: [rally(true, 15, 10)] }, 1)
          .isSetInProgress,
      ).toBe(false);
    });

    it.each([
      ["ended after its last rally", byScore("home"), 1, false],
      [
        "in progress before its last rally, so it can be edited",
        byScore("home"),
        0,
        true,
      ],
      ["in progress without a stored result", null, 1, true],
    ])(
      "treats a set without a target as %s",
      (_label, result, entryIndex, isSetInProgress) => {
        const set = { result, entries: [rally(true, 25, 10)] };
        expect(deriveSetPhase(set, entryIndex)).toEqual({
          isSetInProgress,
          isSetPoint: false,
        });
      },
    );
  });

  it.each([
    ["closed after its last rally", 1, false],
    ["open at an earlier rally, so that rally can be edited", 0, true],
  ])("treats a set ended by hand as %s", (_label, entryIndex, expected) => {
    const set = {
      targetScore: 25,
      result: { winner: "away" as const, endedBy: "set" as const },
      entries: [rally(true, 12, 8)],
    };
    expect(deriveSetPhase(set, entryIndex).isSetInProgress).toBe(expected);
  });

  describe("deriveSetsWon", () => {
    it("counts a finished set for whoever reached target with a two point lead", () => {
      const sets = [
        { targetScore: 25, entries: [rally(true, 25, 20)] },
        { targetScore: 25, entries: [rally(false, 10, 25)] },
      ];
      expect(deriveSetsWon(sets)).toEqual({ home: 1, away: 1 });
    });

    it("does not count a set still in progress", () => {
      const sets = [{ targetScore: 25, entries: [rally(true, 24, 20)] }];
      expect(deriveSetsWon(sets)).toEqual({ home: 0, away: 0 });
    });

    it("does not count a set with no entries yet", () => {
      const sets = [{ targetScore: 25, entries: [] }];
      expect(deriveSetsWon(sets)).toEqual({ home: 0, away: 0 });
    });

    it("judges each set by its own target", () => {
      const sets = [
        { targetScore: 21, entries: [rally(true, 21, 19)] },
        { targetScore: 25, entries: [rally(true, 21, 19)] },
        { targetScore: 15, entries: [rally(true, 15, 10)] },
      ];
      expect(deriveSetsWon(sets)).toEqual({ home: 2, away: 0 });
    });
  });

  describe("deriveGameResults", () => {
    const won = { targetScore: 25, entries: [rally(true, 25, 10)] };
    const lost = { targetScore: 25, entries: [rally(false, 10, 25)] };
    const open = { targetScore: 25, entries: [rally(true, 1, 0)] };
    const empty = { targetScore: 25, entries: [] };
    const given = (winner: "home" | "away", endedBy: "set" | "match") => ({
      winner,
      endedBy,
    });
    const gameOf = (
      setCount: number | null | undefined,
      sets: Parameters<typeof deriveGameResults>[0]["sets"],
      result: Parameters<typeof deriveGameResults>[0]["result"] = null,
    ) => ({ info: { scoring: { setCount } }, sets, result });

    it.each([
      ["without sets", 3, [], null],
      ["while one side has half or less", 3, [won, lost], null],
      ["once we have more than half", 3, [won, lost, won], "home"],
      ["once the opponent has more than half", 5, [lost, lost, lost], "away"],
      ["by its only set", 1, [won], "home"],
      ["at half of an even set count", 4, [won, won], null],
      ["from the sets won, beyond the format", 3, [won, won, lost], "home"],
      ["while a later set is in progress", 3, [won, won, open], null],
      ["when the next set has no rally yet", 3, [won, won, empty], "home"],
      [
        "with a set ended by hand",
        3,
        [won, { ...open, result: given("home", "set") }],
        "home",
      ],
      [
        "with a set stored without a result count",
        undefined,
        [won, won],
        "home",
      ],
      ["without a set limit, by the sets won", null, [won, won, lost], "home"],
      ["without a set limit, level", null, [won, lost], "draw"],
      [
        "without a set limit, level with a set in progress",
        null,
        [won, lost, open],
        null,
      ],
      ["without a set limit, before any set counts", null, [empty], null],
    ])("judges a match %s", (_label, setCount, sets, winner) => {
      expect(deriveGameResults(gameOf(setCount, sets)).result).toEqual(
        winner && { winner, endedBy: "score" },
      );
    });

    it.each([
      ["a set is in progress", [open]],
      ["a later rally decides otherwise", [lost, lost]],
    ])("keeps a match result chosen by hand while %s", (_label, sets) => {
      const chosen = { winner: "draw" as const, endedBy: "manual" as const };
      expect(deriveGameResults(gameOf(3, sets, chosen)).result).toEqual(chosen);
    });

    it("keeps a set result chosen by hand whatever the rallies say", () => {
      const chosen = given("away", "set");
      expect(
        deriveGameResults(gameOf(3, [{ ...won, result: chosen }])).sets,
      ).toEqual([chosen]);
    });

    it("needs a two-point lead at and beyond the target", () => {
      const at = (home: number, away: number) => ({
        targetScore: 15,
        entries: [rally(home > away, home, away)],
      });
      expect(
        deriveGameResults(
          gameOf(5, [at(20, 19), at(15, 14), at(15, 13), at(23, 10)]),
        ).sets,
      ).toEqual([null, null, byScore("home"), byScore("home")]);
    });

    it("ignores a stored score result the rallies no longer support", () => {
      expect(
        deriveGameResults(gameOf(3, [{ ...open, result: byScore("home") }]))
          .sets,
      ).toEqual([null]);
    });

    it("keeps the stored result of a set without a target", () => {
      const stored = (result: ReturnType<typeof byScore> | null) => ({
        result,
        entries: [rally(true, 25, 10)],
      });
      expect(
        deriveGameResults(
          gameOf(3, [stored(byScore("away")), stored(null), lost]),
        ),
      ).toEqual({
        sets: [byScore("away"), null, byScore("away")],
        result: null,
      });
    });
  });

  describe("ended early", () => {
    const scored = (
      home: number,
      away: number,
      result: ScoredSet["result"] = null,
    ): ScoredSet => ({
      lastScore: { home, away },
      targetScore: 25,
      result,
    });
    const bySet = { winner: "home" as const, endedBy: "set" as const };
    const manual = { winner: "home" as const, endedBy: "manual" as const };

    it.each([
      ["a set ended before the score decided it", scored(12, 8, bySet), true],
      ["a set whose score had already decided it", scored(25, 8, bySet), false],
      ["a set that was played out", scored(25, 8, byScore("home")), false],
    ])("reports %s", (_label, set, isEarly) => {
      expect(isSetEndedEarly(set)).toBe(isEarly);
    });

    it.each([
      ["ended before the sets decided it", 3, manual, [scored(25, 8)], true],
      ["holding a set ended early", 3, null, [scored(12, 8, bySet)], true],
      [
        "chosen by hand after the sets decided it",
        1,
        manual,
        [scored(25, 8)],
        false,
      ],
      [
        "without a set limit, ended between sets",
        null,
        manual,
        [scored(25, 8)],
        false,
      ],
      ["played out", 1, byScore("home"), [scored(25, 8)], false],
    ])("reports a match %s", (_label, setCount, result, sets, isEarly) => {
      expect(isMatchEndedEarly({ setCount, result, sets })).toBe(isEarly);
    });
  });

  describe("assertSetCanBeAdded", () => {
    const won = { targetScore: 25, entries: [rally(true, 25, 10)] };
    const lost = { targetScore: 25, entries: [rally(false, 10, 25)] };
    const open = { targetScore: 25, entries: [rally(true, 1, 0)] };
    const add = (setCount: number, sets: (typeof won)[], setIndex: number) =>
      assertSetCanBeAdded({ info: { scoring: { setCount } }, sets }, setIndex);

    it.each([
      ["the first set of a match", 3, [], 0],
      ["the deciding set", 3, [won, lost], 2],
      ["a set while the one before it is open again", 3, [open], 1],
    ])("allows %s", (_label, setCount, sets, setIndex) => {
      expect(() => add(setCount, sets, setIndex)).not.toThrow();
    });

    it.each([
      [
        "a set after a gap",
        3,
        [won],
        2,
        CommonReason.INVALID_INPUT,
        "A set can only be added after the game's last set",
      ],
      [
        "a set where one exists, before it looks at the result",
        1,
        [won],
        0,
        CommonReason.INVALID_INPUT,
        "A set can only be added after the game's last set",
      ],
      [
        "a set in a decided match that has sets left",
        3,
        [won, won],
        2,
        GameReason.MATCH_DECIDED,
        "A set cannot be added to a decided match",
      ],
      [
        "a set in a decided match that has none left, because it is decided",
        1,
        [won],
        1,
        GameReason.MATCH_DECIDED,
        "A set cannot be added to a decided match",
      ],
      [
        "a set beyond the set count of an undecided match",
        1,
        [open],
        1,
        GameReason.SET_COUNT_REACHED,
        "The match format has no further set",
      ],
    ])("refuses %s", (_label, setCount, sets, setIndex, reason, message) => {
      expect(() => add(setCount, sets, setIndex)).toThrow(
        expect.objectContaining({ reason, message }),
      );
    });
  });

  describe("assertSetCountAllowed", () => {
    it("allows as many sets as have started", () => {
      expect(() => assertSetCountAllowed(3, 3)).not.toThrow();
    });

    it("refuses fewer sets than have started", () => {
      expect(() => assertSetCountAllowed(1, 2)).toThrow(
        expect.objectContaining({
          reason: GameReason.SET_COUNT_BELOW_STARTED,
          message: "More sets have started than the format allows",
        }),
      );
    });
  });

  describe("deriveSetStats", () => {
    const legal = () =>
      deriveSetStats([rally(false, 0, 1, "p1"), rally(true, 1, 1, "p2")], set);

    it("counts team and player outcomes from the entries alone", () => {
      const stats = deriveSetStats(
        [rally(true, 1, 0, "p1"), rally(false, 1, 1, "p1")],
        set,
      );

      expect(stats.home[MoveType.ATTACK]).toEqual({ success: 1, error: 1 });
      expect(stats.away[MoveType.DEFENSE]).toEqual({ success: 1, error: 1 });
      expect(stats.players["p1"]![MoveType.ATTACK]).toEqual({
        success: 1,
        error: 1,
      });
    });

    it("leaves out a rally that names no player", () => {
      const stats = deriveSetStats([rally(true, 1, 0)], set);
      expect(Object.keys(stats.players)).toHaveLength(0);
      expect(stats.home[MoveType.ATTACK].success).toBe(1);
    });

    it("rotates only when the home team wins a rally it did not serve", () => {
      const stats = deriveSetStats(
        [rally(true, 1, 0), rally(false, 1, 1), rally(true, 2, 1)],
        set,
      );
      expect(stats.home.rotation).toBe(1);
    });

    it("keeps counting the rest when a rally names no move type", () => {
      const broken = rally(false, 0, 1, "p1");
      delete (broken.home as { type?: MoveType }).type;

      const stats = deriveSetStats([broken, rally(true, 1, 1, "p2")], set);

      expect(stats.home[MoveType.ATTACK]).toEqual({ success: 1, error: 0 });
      expect(stats.away[MoveType.DEFENSE]).toEqual({ success: 0, error: 1 });
      expect(Object.keys(stats.players)).toEqual(["p2"]);
      expect(stats.home.rotation).toBe(legal().home.rotation);
    });

    it("treats a move type outside the enum the same way", () => {
      const broken = rally(false, 0, 1, "p1", 99 as MoveType);

      const stats = deriveSetStats([broken, rally(true, 1, 1, "p2")], set);

      expect(stats.home[MoveType.ATTACK]).toEqual({ success: 1, error: 0 });
      expect(stats.away[MoveType.DEFENSE]).toEqual({ success: 0, error: 1 });
      expect(Object.keys(stats.players)).toEqual(["p2"]);
      expect(stats.home.rotation).toBe(legal().home.rotation);
    });

    it("reports allowances as used counts starting from zero", () => {
      const stats = deriveSetStats(
        [
          { type: EntryType.SUBSTITUTION, team: Side.HOME },
          { type: EntryType.SUBSTITUTION, team: Side.AWAY },
          { type: EntryType.TIMEOUT, team: Side.HOME },
        ],
        set,
      );

      expect(stats.home.substitution).toBe(1);
      expect(stats.away.substitution).toBe(1);
      expect(stats.home.timeout).toBe(1);
      expect(stats.away.timeout).toBe(0);
      expect(SET_ALLOWANCES.substitution - stats.home.substitution).toBe(5);
    });
  });
});
