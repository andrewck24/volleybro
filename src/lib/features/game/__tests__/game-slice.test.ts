import { EntryType, MoveType } from "@/entities/game";
import gameReducer, { gameActions } from "@/lib/features/game/game-slice";
import type { GameView } from "@/lib/features/game/types";
import { scoringMoves } from "@/lib/scoring-moves";

describe("game-slice initialize", () => {
  it("derives set stats even when the game's stored counters were never written", () => {
    const game = {
      id: "game-1",
      info: { scoring: { setCount: 5, decidingSetPoints: 15 } },
      sets: [
        {
          options: { serve: "home" },
          entries: [
            {
              type: EntryType.RALLY,
              win: true,
              home: {
                score: 1,
                type: MoveType.ATTACK,
                num: 1,
                player: { id: "player-1", zone: 1 },
              },
              away: { score: 0, type: MoveType.DEFENSE, num: 1 },
            },
          ],
        },
      ],
      teams: {
        home: { players: [{ id: "player-1", stats: [] }], stats: [] },
        away: { players: [], stats: [] },
      },
    } as unknown as GameView;

    const state = gameReducer(
      undefined,
      gameActions.initialize({ game, setIndex: 0 }),
    );

    expect(state.general.status.stats.home[MoveType.ATTACK].success).toBe(1);
    expect(state.general.status.stats.away[MoveType.DEFENSE].error).toBe(1);
    expect(
      state.general.status.stats.players["player-1"]?.[MoveType.ATTACK],
    ).toEqual({ success: 1, error: 0 });
  });
});

describe("game-slice setEditingEntryStatus", () => {
  it("loads the target entry's identity onto the editing draft", () => {
    const game = {
      id: "game-1",
      info: { scoring: { setCount: 5, decidingSetPoints: 15 } },
      sets: [
        {
          options: { serve: "home" },
          entries: [
            {
              type: EntryType.RALLY,
              id: "entry-1",
              seq: 0,
              win: true,
              home: {
                score: 1,
                type: MoveType.ATTACK,
                num: 1,
                player: { id: "player-1", zone: 1 },
              },
              away: { score: 0, type: MoveType.DEFENSE, num: 1 },
            },
          ],
        },
      ],
      teams: {
        home: { players: [{ id: "player-1", stats: [] }], stats: [] },
        away: { players: [], stats: [] },
      },
    } as unknown as GameView;

    const initialized = gameReducer(
      undefined,
      gameActions.initialize({ game, setIndex: 0 }),
    );
    const state = gameReducer(
      initialized,
      gameActions.setEditingEntryStatus({ game, entryIndex: 0 }),
    );

    expect(state.editing.entryDraft.id).toBe("entry-1");
    expect(state.editing.entryDraft.seq).toBe(0);
  });
});

describe("game-slice initialize keeps the step the recorder is on", () => {
  const gameNamed = (id: string) =>
    ({
      id,
      info: { scoring: { setCount: 5, decidingSetPoints: 15 } },
      sets: [{ options: { serve: "home" }, entries: [] }],
      teams: {
        home: { players: [], stats: [] },
        away: { players: [], stats: [] },
      },
    }) as unknown as GameView;

  it("on the same set, so a return from editing does not send the panel back to the first step", () => {
    const game = gameNamed("game-1");
    let state = gameReducer(
      undefined,
      gameActions.initialize({ game, setIndex: 0 }),
    );
    state = gameReducer(
      state,
      gameActions.setPanel({ mode: "general", panel: "away" }),
    );

    state = gameReducer(state, gameActions.initialize({ game, setIndex: 0 }));

    expect(state.general.status.panel).toBe("away");
  });

  it("but starts at the first step for another game or set", () => {
    let state = gameReducer(
      undefined,
      gameActions.initialize({ game: gameNamed("game-1"), setIndex: 0 }),
    );
    state = gameReducer(
      state,
      gameActions.setPanel({ mode: "general", panel: "away" }),
    );

    const other = gameReducer(
      state,
      gameActions.initialize({ game: gameNamed("game-2"), setIndex: 0 }),
    );

    expect(other.general.status.panel).toBe("home");
  });
});

describe("game-slice initialize discards the unsent draft of another game or set", () => {
  const setAt = (home: number, away: number) => ({
    options: { serve: "home" },
    entries: [
      {
        type: EntryType.RALLY,
        win: true,
        home: {
          score: home,
          type: MoveType.ATTACK,
          num: 1,
          player: { id: "player-1", zone: 1 },
        },
        away: { score: away, type: MoveType.DEFENSE, num: 1 },
      },
    ],
  });
  const gameOf = (id: string, ...sets: ReturnType<typeof setAt>[]) =>
    ({
      id,
      info: { scoring: { setCount: 5, decidingSetPoints: 15 } },
      sets,
      teams: {
        home: { players: [], stats: [] },
        away: { players: [], stats: [] },
      },
    }) as unknown as GameView;
  const game = gameOf("game-1", setAt(3, 2), setAt(9, 7));
  const otherGame = gameOf("game-2", setAt(5, 11));

  const open = (
    state: ReturnType<typeof gameReducer> | undefined,
    target: GameView,
    setIndex: number,
  ) => gameReducer(state, gameActions.initialize({ game: target, setIndex }));

  const withDraft = (state: ReturnType<typeof gameReducer>) =>
    [
      gameActions.setEntryDraftPlayer({
        mode: "general",
        id: "player-1",
        zone: 1,
      }),
      gameActions.setEntryDraftHomeMove({
        mode: "general",
        move: scoringMoves[0]!,
      }),
      gameActions.setEntryDraftSubstitution({
        mode: "general",
        playerId: "player-2",
      }),
    ].reduce(gameReducer, state);

  const blankDraftAt = (home: number, away: number) => ({
    id: "",
    seq: 0,
    win: null,
    home: { score: home, type: null, num: null, player: { id: "", zone: 0 } },
    away: { score: away, type: null, num: null, player: { id: "", zone: 0 } },
  });

  it.each([
    { change: "set", target: game, setIndex: 1, scores: [9, 7] as const },
    {
      change: "game",
      target: otherGame,
      setIndex: 0,
      scores: [5, 11] as const,
    },
  ])(
    "starts a blank draft at the scores of another $change",
    ({ target, setIndex, scores }) => {
      const state = open(withDraft(open(undefined, game, 0)), target, setIndex);

      expect(state.general.entryDraft).toEqual(blankDraftAt(...scores));
    },
  );

  it("does not bring the draft back on a return to the set it came from", () => {
    const away = open(withDraft(open(undefined, game, 0)), otherGame, 0);

    const back = open(away, game, 0);

    expect(back.general.entryDraft).toEqual(blankDraftAt(3, 2));
  });

  it("keeps the draft when the same set is read again", () => {
    const drafted = withDraft(open(undefined, game, 0));

    const state = open(drafted, structuredClone(game), 0);

    expect(state.general.entryDraft).toEqual(drafted.general.entryDraft);
  });

  it("keeps the draft through the entry editor on the same set", () => {
    const drafted = withDraft(open(undefined, game, 0));
    const editing = gameReducer(
      drafted,
      gameActions.setEditingEntryStatus({ game, entryIndex: 0 }),
    );
    const closed = gameReducer(editing, gameActions.closeEntryEdit());

    const state = open(closed, game, 0);

    expect(state.general.entryDraft).toEqual(drafted.general.entryDraft);
  });
});
