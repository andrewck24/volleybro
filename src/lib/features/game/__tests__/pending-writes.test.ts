import { EntryType } from "@/entities/game";
import { ralliesTo, rallyTo } from "@test/support/fixtures/rallies";
import {
  createScoredGame,
  createScoredSet,
} from "@test/support/fixtures/scored-game";
import { currentLineups } from "@test/support/fixtures/lineup-writes";
import {
  applyFlushedEntries,
  deriveSyncStatus,
  failedWriteAction,
  isPendingWrite,
  mergePendingEntries,
  nextAttemptDelayMs,
  unscheduledWrite,
} from "@/lib/features/game/pending-writes";
import type {
  GameView,
  PendingEntry,
  PendingWritesState,
} from "@/lib/features/game/types";

const makePendingEntry = (
  overrides: Partial<PendingEntry> = {},
): PendingEntry => ({
  entry: { id: "e1", seq: 0, win: true, home: {}, away: {} } as never,
  gameId: "game-1",
  setIndex: 0,
  attempts: 0,
  nextAttemptAt: Date.now(),
  ...overrides,
});

const stateOf = (
  pending: PendingEntry[],
  storageUnavailable = false,
): PendingWritesState => ({ pending, storageUnavailable });

const retryable = { code: "TRANSIENT", reason: "NETWORK_ERROR", status: 503 };
const notRetryable = { code: "VALIDATION", reason: "BAD_REQUEST", status: 400 };

describe("deriveSyncStatus", () => {
  it("reads synced when the queue is empty", () => {
    expect(deriveSyncStatus(stateOf([]), "game-1")).toBe("synced");
  });

  it("reads syncing while attempts are below the threshold", () => {
    expect(
      deriveSyncStatus(stateOf([makePendingEntry({ attempts: 0 })]), "game-1"),
    ).toBe("syncing");
  });

  it("still reads syncing after a single measured failure", () => {
    const state = stateOf([
      makePendingEntry({ attempts: 1, lastError: retryable as never }),
    ]);
    expect(deriveSyncStatus(state, "game-1")).toBe("syncing");
  });

  it("reads unsent once any entry has failed twice", () => {
    const state = stateOf([
      makePendingEntry({ entry: { id: "e1" } as never, attempts: 0 }),
      makePendingEntry({
        entry: { id: "e2" } as never,
        attempts: 2,
        lastError: retryable as never,
      }),
    ]);
    expect(deriveSyncStatus(state, "game-1")).toBe("unsent");
  });

  it("reads failed when an entry cannot be attempted again", () => {
    const state = stateOf([
      makePendingEntry({ attempts: 1, lastError: notRetryable as never }),
    ]);
    expect(deriveSyncStatus(state, "game-1")).toBe("failed");
  });

  it("prefers failed over unsent when both are true", () => {
    const state = stateOf([
      makePendingEntry({
        entry: { id: "e1" } as never,
        attempts: 3,
        lastError: retryable as never,
      }),
      makePendingEntry({
        entry: { id: "e2" } as never,
        attempts: 1,
        lastError: notRetryable as never,
      }),
    ]);
    expect(deriveSyncStatus(state, "game-1")).toBe("failed");
  });

  it("reads unwritable even when the queue is empty", () => {
    expect(deriveSyncStatus(stateOf([], true), "game-1")).toBe("unwritable");
  });

  it("prefers unwritable over failed, because everything unsent is at stake", () => {
    const state = stateOf(
      [makePendingEntry({ attempts: 1, lastError: notRetryable as never })],
      true,
    );
    expect(deriveSyncStatus(state, "game-1")).toBe("unwritable");
  });

  it("ignores another game's queue", () => {
    const state = stateOf([
      makePendingEntry({ gameId: "game-2", attempts: 5 }),
    ]);
    expect(deriveSyncStatus(state, "game-1")).toBe("synced");
  });
});

describe("failedWriteAction for mixed entries", () => {
  it("offers an action only for the terminally failed entry", () => {
    const state = stateOf([
      makePendingEntry({
        entry: { id: "e1" } as never,
        attempts: 1,
        lastError: notRetryable as never,
      }),
      makePendingEntry({
        entry: { id: "e2" } as never,
        attempts: 4,
        nextAttemptAt: null,
        lastError: retryable as never,
      }),
    ]);
    expect(failedWriteAction(state, "e1")).toBe("fix");
    expect(failedWriteAction(state, "e2")).toBeNull();
  });
});

describe("failedWriteAction", () => {
  const sessionRequired = {
    code: "AUTHENTICATION",
    reason: "SESSION_REQUIRED",
    status: 401,
  };
  const actionFor = (...items: Partial<PendingEntry>[]) =>
    failedWriteAction(stateOf(items.map(makePendingEntry)), "e1");

  it.each([
    [
      "nothing while another attempt may still work",
      { lastError: retryable },
      null,
    ],
    [
      "a retry once the session expired",
      { lastError: sessionRequired },
      "retry",
    ],
    [
      "a discard for a rejected edit",
      { lastError: notRetryable, isEdit: true },
      "discard",
    ],
    ["a fix for a rejected creation", { lastError: notRetryable }, "fix"],
  ])("offers %s", (_name, overrides, expected) => {
    expect(actionFor(overrides as Partial<PendingEntry>)).toBe(expected);
  });

  it("still offers the discard while a newer write of the same entry waits to be sent", () => {
    expect(
      actionFor(
        { lastError: notRetryable as never, isEdit: true },
        { isEdit: true },
      ),
    ).toBe("discard");
  });
});

describe("isPendingWrite", () => {
  it("is true only for an entry with a scheduled attempt", () => {
    const state: PendingWritesState = {
      pending: [
        makePendingEntry({
          entry: { id: "e1" } as never,
          nextAttemptAt: Date.now() + 2000,
        }),
        makePendingEntry({
          entry: { id: "e2" } as never,
          nextAttemptAt: null,
        }),
      ],
      storageUnavailable: false,
    };
    expect(isPendingWrite(state, "e1")).toBe(true);
    expect(isPendingWrite(state, "e2")).toBe(false);
  });
});

describe("edit write status", () => {
  const creation = {
    ...makePendingEntry().entry,
    at: "2026-01-01T09:00:00.000Z",
  };
  const scheduledCreation = makePendingEntry({ entry: creation });
  const exhaustedCreation = makePendingEntry({
    entry: creation,
    attempts: 4,
    nextAttemptAt: null,
    lastError: { code: "TRANSIENT", reason: "NETWORK", status: 503 },
  });
  const edit = { ...creation, at: "2026-01-01T09:05:00.000Z" };
  const scheduledEdit = makePendingEntry({ entry: edit });
  const refusedEdit = makePendingEntry({
    entry: edit,
    attempts: 1,
    nextAttemptAt: null,
    lastError: { code: "VALIDATION", reason: "BAD_REQUEST", status: 400 },
  });
  const editKey = "e1@2026-01-01T09:05:00.000Z";

  it.each([
    {
      scenario: "the edit is scheduled and creation is exhausted",
      pending: [exhaustedCreation, scheduledEdit],
      key: editKey,
      isScheduled: true,
      isUnscheduled: false,
    },
    {
      scenario: "the edit is refused and creation is scheduled",
      pending: [scheduledCreation, refusedEdit],
      key: editKey,
      isScheduled: false,
      isUnscheduled: true,
    },
    {
      scenario: "only creation is scheduled",
      pending: [scheduledCreation],
      key: null,
      isScheduled: false,
      isUnscheduled: false,
    },
    {
      scenario: "only creation is exhausted",
      pending: [exhaustedCreation],
      key: null,
      isScheduled: false,
      isUnscheduled: false,
    },
  ])(
    "classifies the edit when $scenario",
    ({ pending, key, isScheduled, isUnscheduled }) => {
      const state = stateOf(pending);

      expect(isPendingWrite(state, key)).toBe(isScheduled);
      expect(unscheduledWrite(state, key) !== undefined).toBe(isUnscheduled);
    },
  );
});

describe("nextAttemptDelayMs", () => {
  it("walks the background backoff table by attempt count", () => {
    const delays = [2000, 5000, 15000];
    delays.forEach((delay, index) => {
      expect(nextAttemptDelayMs(index + 1)).toBe(delay);
    });
  });

  it("is exhausted once attempts run past the table", () => {
    expect(nextAttemptDelayMs(4)).toBeNull();
  });
});

const makeGame = (entrySeqs: number[][]): GameView =>
  ({
    id: "game-1",
    result: null,
    sets: entrySeqs.map((seqs) => ({
      result: null,
      entries: seqs.map((seq) => ({ type: "rally", id: `s${seq}`, seq })),
    })),
  }) as never;

const queued = (
  id: string,
  seq: number,
  overrides: Partial<PendingEntry> = {},
) =>
  makePendingEntry({
    entry: { id, seq, win: true, home: {}, away: {} } as never,
    ...overrides,
  });

const seqsOf = (game: GameView | undefined, setIndex = 0) =>
  game?.sets[setIndex]?.entries.map((e) => e.id);

describe("mergePendingEntries", () => {
  it("returns the same game when nothing is queued for it", () => {
    const game = makeGame([[0, 1]]);
    expect(mergePendingEntries(game, [], "game-1")).toBe(game);
    expect(mergePendingEntries(game, [queued("q", 2)], "game-2")).toBe(game);
  });

  it("takes the last queued item when one id is queued twice", () => {
    const merged = mergePendingEntries(
      makeGame([[0]]),
      [
        queued("q", 1, { attempts: 1 }),
        makePendingEntry({
          entry: { id: "q", seq: 1, win: false, home: {}, away: {} } as never,
        }),
      ],
      "game-1",
    );
    expect(seqsOf(merged)).toEqual(["s0", "q"]);
    expect(merged?.sets[0]?.entries[1]).toMatchObject({ win: false });
  });

  it("merges each set's queue into that set only", () => {
    const merged = mergePendingEntries(
      makeGame([[0], [0]]),
      [queued("q", 1, { setIndex: 1 })],
      "game-1",
    );
    expect(seqsOf(merged, 0)).toEqual(["s0"]);
    expect(seqsOf(merged, 1)).toEqual(["s0", "q"]);
  });

  it("skips a queued entry whose seq differs from the stored one and still applies the rest", () => {
    const game = makeGame([[0, 1]]);
    let merged: GameView | undefined;
    expect(() => {
      merged = mergePendingEntries(
        game,
        [queued("s1", 5), queued("q", 2)],
        "game-1",
      );
    }).not.toThrow();
    expect(seqsOf(merged)).toEqual(["s0", "s1", "q"]);
    expect(merged?.sets[0]?.entries[1]).toMatchObject({ seq: 1 });
  });

  it("skips a queued entry whose seq differs from an earlier queued one", () => {
    const merged = mergePendingEntries(
      makeGame([[0]]),
      [queued("q", 1), queued("q", 3)],
      "game-1",
    );
    expect(merged?.sets[0]?.entries.map((e) => e.seq)).toEqual([0, 1]);
  });

  it("leaves the results alone", () => {
    const game = makeGame([[0]]);
    game.result = null;
    const merged = mergePendingEntries(game, [queued("q", 1)], "game-1");
    expect(merged?.result).toBeNull();
    expect(merged?.sets[0]?.result).toBeNull();
  });

  it("does not touch the game it was given", () => {
    const game = makeGame([[0]]);
    const before = JSON.stringify(game);
    mergePendingEntries(game, [queued("q", 1)], "game-1");
    expect(JSON.stringify(game)).toBe(before);
  });

  it("merges an entry that can never be sent, so its failure can be shown", () => {
    const merged = mergePendingEntries(
      makeGame([[0]]),
      [
        queued("q", 1, {
          nextAttemptAt: null,
          lastError: notRetryable as never,
        }),
      ],
      "game-1",
    );
    expect(seqsOf(merged)).toEqual(["s0", "q"]);
  });

  it("returns undefined while the game has not loaded", () => {
    expect(
      mergePendingEntries(undefined, [queued("q", 1)], "game-1"),
    ).toBeUndefined();
  });
});

describe("queued substitutions", () => {
  const lineup = {
    options: { liberoReplaceMode: 0, liberoReplacePosition: "" },
    starting: [{ gamePlayerId: "p1", position: "OH" }],
    liberos: [],
    substitutes: [{ gamePlayerId: "p2", position: "OH" }],
  };
  const game = () =>
    ({
      id: "game-1",
      sets: [
        {
          startingLineups: { home: lineup },
          entries: [],
        },
      ],
    }) as unknown as GameView;
  const substitution = (players: { in: string; out: string }) => ({
    type: EntryType.SUBSTITUTION,
    id: "sub-1",
    seq: 0,
    at: "2026-10-27T01:02:03.000Z",
    team: "home",
    players,
  });
  const onCourt = (merged: GameView | undefined) =>
    merged &&
    currentLineups(merged.sets[0]!).home.starting.map((p) => p.gamePlayerId);

  it("keeps the confirmed lineup when a queued substitution cannot apply", () => {
    const merged = mergePendingEntries(
      game(),
      [
        makePendingEntry({
          entry: substitution({ in: "p2", out: "p9" }) as never,
        }),
      ],
      "game-1",
    );

    expect(onCourt(merged)).toEqual(["p1"]);
    expect(merged?.sets[0]?.entries).toHaveLength(1);
  });

  it("derives the lineup from the entries the server confirms", () => {
    const confirmed = [
      { ...substitution({ in: "p2", out: "p1" }), recordedBy: "u1" },
    ];

    const merged = applyFlushedEntries(game(), 0, confirmed as never);

    expect(onCourt(merged)).toEqual(["p2"]);
  });
});

describe("applyFlushedEntries in a match ended by hand", () => {
  const manual = { winner: "home", endedBy: "manual" };
  const lost = (home: number, away: number) => ({
    ...rallyTo(home, away),
    home: undefined,
    away: { action: "attack-point" },
  });
  const flushed = (entries: object[]) =>
    applyFlushedEntries(
      {
        ...createScoredGame(createScoredSet(25, 23, { win: true })),
        result: manual,
      } as unknown as GameView,
      0,
      entries as never,
    );

  it("opens the match when the last rally went to the other side", () => {
    expect(
      flushed(ralliesTo(25, 23).with(-1, lost(25, 23) as never)),
    ).toMatchObject({ result: null, sets: [{ result: null }] });
  });

  it("leaves the match over when the answer holds a late rally of another device", () => {
    expect(flushed([...ralliesTo(25, 23), lost(25, 24)])!.result).toEqual(
      manual,
    );
  });
});
