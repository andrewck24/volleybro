import { EntryType, type EntryIdentity } from "@/entities/game";
import { Position } from "@/entities/team";
import { applyEntry, deriveEntryPhase } from "@/lib/features/game/helpers";
import type { GameView, RallyView } from "@/lib/features/game/types";
import { contentOf, toEntryView } from "@test/support/fixtures/entries";
import { ralliesTo, rallyTo } from "@test/support/fixtures/rallies";
import { byScore } from "@test/support/fixtures/results";

const record = (
  { setIndex, entryIndex }: { setIndex: number; entryIndex: number },
  draft: RallyView & EntryIdentity,
  game: GameView,
) => {
  const phase = deriveEntryPhase(game, setIndex, entryIndex, draft);
  return { phase, game: applyEntry(game, setIndex, draft) };
};

describe("rally.helper.ts", () => {
  const mockRally: RallyView & EntryIdentity = {
    id: "entry-mock",
    seq: 1,
    home: { action: "attack-point", gamePlayerId: "player-1" },
    away: { action: "defense-fault" },
  };

  const createMockGame = (): GameView => ({
    id: "game-1",
    result: null,
    teamId: "team-1",
    info: {
      format: {
        maxSets: 5,
        targetScore: 25,
        decidingSetTargetScore: 15,
      },
    },
    sets: [
      {
        result: null,
        targetScore: 25,
        startingLineups: {
          home: {
            options: {
              liberoReplaceMode: 0,
              liberoReplacePosition: Position.NONE,
            },
            starting: [
              { gamePlayerId: "player-1", position: Position.OH },
              { gamePlayerId: "player-2", position: Position.MB },
            ],
            liberos: [{ gamePlayerId: "player-7", position: Position.L }],
            substitutes: [{ gamePlayerId: "player-8", position: Position.OH }],
          },
          away: {
            options: {
              liberoReplaceMode: 0,
              liberoReplacePosition: Position.NONE,
            },
            starting: [{ gamePlayerId: "rival-1", position: Position.OH }],
            liberos: [],
            substitutes: [{ gamePlayerId: "rival-2", position: Position.OH }],
          },
        },
        entries: [
          {
            type: EntryType.RALLY,
            id: "entry-0",
            seq: 0,
            home: { action: "serve-point", gamePlayerId: "player-1" },
            away: { action: "reception-fault" },
          },
        ],
        options: { serve: "home" },
      },
    ],
    teams: {
      home: {
        id: "team-1",
        name: "Home Team",
        players: [{ id: "player-1", name: "Player 1", number: 1 }],
        staffs: [],
      },
      away: {
        id: "team-2",
        name: "Away Team",
        players: [{ id: "rival-1", name: "Rival 1", number: 1 }],
        staffs: [],
      },
    },
  });

  const finishedSet = (game: GameView, win: boolean) => ({
    ...game.sets[0]!,
    result: byScore(win),
    entries: ralliesTo(win ? 25 : 20, win ? 20 : 25).map(toEntryView),
  });
  const newSet = (game: GameView, targetScore: number) => ({
    ...game.sets[0]!,
    targetScore,
    entries: [],
  });

  describe("createRallyOptimistic", () => {
    const mockParams = {
      setIndex: 0,
      entryIndex: 1,
    };

    it("should create new rally entry at specified index", () => {
      const mockGame = createMockGame();

      const result = record(mockParams, mockRally, mockGame);

      expect(result.game.sets[0]!.entries[1]).toEqual({
        type: EntryType.RALLY,
        ...mockRally,
      });
    });

    it("should not mutate the game passed in", () => {
      const mockGame = createMockGame();
      const before = JSON.parse(JSON.stringify(mockGame));

      const result = record(mockParams, mockRally, mockGame);

      expect(mockGame).toEqual(before);
      expect(result.game).not.toBe(mockGame);
    });
  });

  describe("updateRallyOptimistic", () => {
    const mockParams = {
      setIndex: 0,
      entryIndex: 0,
    };

    const newRally: RallyView & EntryIdentity = {
      ...mockRally,
      id: "entry-0",
      seq: 0,
    };

    it("should update existing rally entry with new data", () => {
      const mockGame = createMockGame();

      const result = record(mockParams, newRally, mockGame);

      expect(result.game.sets[0]!.entries[0]).toEqual({
        type: EntryType.RALLY,
        ...newRally,
      });
    });

    it("should not mutate the game passed in", () => {
      const mockGame = createMockGame();
      const before = JSON.parse(JSON.stringify(mockGame));

      const result = record(mockParams, newRally, mockGame);

      expect(mockGame).toEqual(before);
      expect(result.game).not.toBe(mockGame);
    });
  });

  describe("the phase and results after the last rally", () => {
    const recordTo = (
      [home, away]: [number, number],
      targetScore = 25,
      ...earlier: boolean[]
    ) => {
      const game = createMockGame();
      const setIndex = earlier.length;
      const last = contentOf(rallyTo(home, away));
      return record({ setIndex, entryIndex: last.seq }, last, {
        ...game,
        sets: [
          ...earlier.map((win) => finishedSet(game, win)),
          {
            ...newSet(game, targetScore),
            entries: ralliesTo(home, away).slice(0, -1).map(toEntryView),
          },
        ],
      });
    };

    it.each<
      [string, [number, number], number, boolean, boolean, boolean | null]
    >([
      ["goes on below the target", [20, 18], 25, true, false, null],
      ["is at set point", [24, 22], 25, true, true, null],
      [
        "is won at the target with two points",
        [25, 23],
        25,
        false,
        false,
        true,
      ],
      [
        "is lost at the target with two points",
        [23, 25],
        25,
        false,
        false,
        false,
      ],
      [
        "is won at the lower target of a deciding set",
        [15, 13],
        15,
        false,
        false,
        true,
      ],
    ])(
      "a set %s",
      (_name, score, targetScore, isSetInProgress, isSetPoint, win) => {
        const { phase, game } = recordTo(score, targetScore);

        expect(phase).toEqual({ isSetInProgress, isSetPoint });
        expect(game.sets[0]!.result).toEqual(byScore(win));
      },
    );

    it.each<[string, [number, number], number, boolean[], boolean | null]>([
      ["won 3-0", [25, 20], 25, [true, true], true],
      ["lost 2-3", [13, 15], 15, [true, false, true, false], false],
      ["undecided at 2-1", [10, 5], 25, [true, false, true], null],
    ])("a match is %s", (_name, score, targetScore, earlier, win) => {
      const { game } = recordTo(score, targetScore, ...earlier);

      expect(game.result).toEqual(byScore(win));
    });

    it("keeps the stored results when the set has no target score", () => {
      const mockGame = createMockGame();
      const { targetScore: _targetScore, ...older } = finishedSet(
        mockGame,
        true,
      );
      const stored = { ...mockGame, result: byScore(false), sets: [older] };
      const edited: RallyView & EntryIdentity = {
        ...contentOf(rallyTo(25, 20)),
        away: { action: "defense-fault" },
      };

      const { game } = record({ setIndex: 0, entryIndex: 44 }, edited, stored);

      expect(game.sets[0]!.entries[44]).toMatchObject({
        away: { action: "defense-fault" },
      });
      expect(game.sets[0]!.result).toEqual(byScore(true));
      expect(game.result).toEqual(byScore(false));
    });
  });
});
