import { CommonReason, GameReason, ValidationError } from "@/entities/errors";
import {
  EntryType,
  planEntryUpserts,
  type Entry,
  type SetLineups,
  upsertEntries,
} from "@/entities/game";
import type { EntryContent } from "@test/support/fixtures/entries";
import { rallyWonBy } from "@test/support/fixtures/rallies";
import {
  currentLineups,
  lineup,
  onCourt,
  sub,
} from "@test/support/fixtures/lineup-writes";

const startingLineups: SetLineups = { home: lineup() };

const rally = (
  seq: number,
  winner: "home" | "away" = "home",
  gamePlayerId?: string,
): EntryContent => ({
  type: EntryType.RALLY,
  id: `rally-${seq}`,
  seq,
  ...rallyWonBy(winner, gamePlayerId),
});

const at = new Date("2026-01-01T10:00:00Z");
const later = new Date("2026-01-01T10:05:00Z");
const record = { recordedBy: "p1", recordedAt: at };
const stored = (entry: EntryContent): Entry => ({ ...entry, ...record });

const emptySet = { startingLineups, entries: [] as Entry[] };
const setOf = (...entries: EntryContent[]) => ({
  startingLineups,
  entries: entries.map(stored),
});

describe("upsertEntries", () => {
  it("overwrites by id and orders by seq", () => {
    const result = upsertEntries(
      { startingLineups, entries: [rally(2), rally(1, "away")] },
      [rally(2, "home", "p2"), rally(4)],
    );
    if ("invalid" in result) throw new Error("expected a set");
    expect(result.set.entries.map((e) => [e.id, e.seq])).toEqual([
      ["rally-1", 1],
      ["rally-2", 2],
      ["rally-4", 4],
    ]);
    expect(result.set.entries[1]).toMatchObject({
      home: { gamePlayerId: "p2" },
    });
  });

  it("refuses a write that changes the seq of a stored id", () => {
    expect(() =>
      upsertEntries(setOf(rally(1, "away")), [
        stored({ ...rally(1, "away"), seq: 3 }),
      ]),
    ).toThrow(
      expect.objectContaining({ reason: GameReason.ENTRY_SEQ_CHANGED }),
    );
  });

  it("returns the refused substitution with the score before it", () => {
    const result = upsertEntries(
      { startingLineups, entries: [rally(0, "away"), rally(1)] },
      [sub(2, "z", "x")],
    );
    expect(result).toMatchObject({
      invalid: { substitutionId: "sub-2", scoreBefore: { home: 1, away: 1 } },
    });
  });

  it("refuses a write that breaks a later recorded substitution", () => {
    const result = upsertEntries(
      { startingLineups, entries: [sub(2, "a", "x")] },
      [sub(1, "a", "y")],
    );
    expect(result).toMatchObject({
      invalid: { substitutionId: "sub-2", scoreBefore: { home: 0, away: 0 } },
    });
  });

  it("returns the merged entries when refusing", () => {
    const result = upsertEntries({ startingLineups, entries: [rally(3)] }, [
      sub(2, "z", "x"),
      rally(1, "away"),
    ]);
    if (!("invalid" in result)) throw new Error("expected a refusal");
    expect(result.set.entries.map((e) => e.id)).toEqual([
      "rally-1",
      "sub-2",
      "rally-3",
    ]);
  });
});

describe("planEntryUpserts", () => {
  const setTo = (targetScore: number, ...entries: EntryContent[]) => ({
    ...setOf(...entries),
    targetScore,
  });

  it("creates an unknown id, stamping the recorder and the client's action time", () => {
    const result = planEntryUpserts(emptySet, [{ entry: rally(1), at }], "p1");
    if ("invalid" in result) throw new Error("expected a set");
    const created = { ...rally(1), recordedBy: "p1", recordedAt: at };
    expect(result.steps).toEqual([{ id: "rally-1", created }]);
    expect(result.set.entries).toEqual([created]);
  });

  it("takes a resend carrying other content as no step and keeps the stored content", () => {
    const set = setOf(sub(1, "a", "x"));
    const result = planEntryUpserts(
      set,
      [{ entry: sub(1, "a", "y"), at }],
      "p1",
    );
    if ("invalid" in result) throw new Error("expected a set");
    expect(result.steps).toEqual([]);
    expect(result.set.entries).toEqual(set.entries);
    expect(onCourt(result.set)).toEqual(["x", "b", "c", "d", "e", "f"]);
  });

  it("keeps the rally and both attributions when someone else resends the recording", () => {
    const original = rally(1);
    const set = {
      ...emptySet,
      entries: [{ ...original, ...record, editedBy: "p2", editedAt: later }],
    };
    const result = planEntryUpserts(
      set,
      [{ entry: rally(1, "home", "p2"), at }],
      "p3",
    );
    expect(result.set.entries).toEqual(set.entries);
  });

  it("keeps the recorder and stamps the last editor on an edit", () => {
    const set = setOf(rally(1));
    const result = planEntryUpserts(
      set,
      [{ entry: rally(1, "home", "p2"), at: later }],
      "p2",
    );
    if ("invalid" in result) throw new Error("expected a set");
    const edited = {
      ...rally(1, "home", "p2"),
      ...record,
      editedBy: "p2",
      editedAt: later,
    };
    expect(result.steps).toEqual([{ id: "rally-1", edited }]);
    expect(result.set.entries).toEqual([edited]);
  });

  it.each([
    [
      "an edit",
      setOf(rally(1)),
      [{ entry: { ...rally(1, "home", "p2"), seq: 2 }, at: later }],
      "p2",
    ],
    [
      "a resend of the same recorder and instant",
      setOf(rally(1)),
      [{ entry: { ...rally(1), seq: 2 }, at }],
      "p1",
    ],
    [
      "an edit after a create in the same batch",
      emptySet,
      [
        { entry: rally(1), at },
        { entry: { ...rally(1, "home", "p2"), seq: 2 }, at: later },
      ],
      "p1",
    ],
  ])("rejects %s that changes the seq", (_, set, writes, operator) => {
    expect(() => planEntryUpserts(set, writes, operator)).toThrow(
      expect.objectContaining({ reason: GameReason.ENTRY_SEQ_CHANGED }),
    );
  });

  it.each([
    [
      "a stored rally",
      setOf(rally(1)),
      [{ entry: rally(1, "away"), at: later }],
    ],
    [
      "a rally created earlier in the same batch",
      emptySet,
      [
        { entry: rally(1), at },
        { entry: rally(1, "away"), at: later },
      ],
    ],
    [
      "an earlier rally of a set that is over",
      setTo(2, rally(1), rally(2)),
      [{ entry: rally(1, "away"), at: later }],
    ],
  ])("rejects an edit of %s that changes the winner", (_, set, writes) => {
    expect(() => planEntryUpserts(set, writes, "p1")).toThrow(
      expect.objectContaining({ reason: GameReason.ENTRY_WINNER_CHANGED }),
    );
  });

  it.each([
    ["that the score ended", setTo(2, rally(1), rally(2))],
    [
      "with a substitution after that rally",
      setTo(2, rally(1), rally(2), sub(3, "a", "x")),
    ],
    [
      "ended by hand",
      {
        ...setTo(25, rally(1), rally(2)),
        result: { winner: "home" as const, endedBy: "set" as const },
      },
    ],
  ])("accepts a new winner for the last rally of a set %s", (_, set) => {
    const result = planEntryUpserts(
      set,
      [{ entry: rally(2, "away"), at: later }],
      "p1",
    );
    expect(result).toMatchObject({
      steps: [{ id: "rally-2", edited: rallyWonBy("away") }],
    });
  });

  it("judges a new winner by the set as the earlier writes of its batch left it", () => {
    const result = planEntryUpserts(
      setTo(3, rally(1), rally(3)),
      [
        { entry: rally(2), at },
        { entry: rally(3, "away"), at: later },
      ],
      "p1",
    );
    expect(result).toMatchObject({
      steps: [
        { id: "rally-2", created: {} },
        { id: "rally-3", edited: rallyWonBy("away") },
      ],
    });
  });

  it("ignores a resent creation whose winner was changed after it was stored", () => {
    const set = setTo(2, rally(1), rally(2, "away"));
    const result = planEntryUpserts(set, [{ entry: rally(2), at }], "p1");
    expect(result).toMatchObject({ steps: [], set: { entries: set.entries } });
  });

  it.each([
    [
      "a stored rally into a substitution",
      setOf(rally(1)),
      [{ entry: { ...sub(1, "a", "x"), id: "rally-1" }, at: later }],
    ],
    [
      "a stored substitution into a rally",
      setOf({ ...sub(1, "a", "x") }),
      [{ entry: { ...rally(1), id: "sub-1" }, at: later }],
    ],
  ])("rejects an edit that turns %s", (_, set, writes) => {
    expect(() => planEntryUpserts(set, writes, "p1")).toThrow(
      expect.objectContaining({ reason: GameReason.ENTRY_TYPE_CHANGED }),
    );
  });

  it("classifies a later write of an id against the earlier one in the batch", () => {
    const result = planEntryUpserts(
      emptySet,
      [
        { entry: rally(1), at },
        { entry: rally(1, "home", "p2"), at: later },
      ],
      "p1",
    );
    if ("invalid" in result) throw new Error("expected a set");
    expect(result.steps.map((s) => Object.keys(s))).toEqual([
      ["id", "created"],
      ["id", "edited"],
    ]);
  });

  it("refuses a rally whose two actions cannot belong together", () => {
    const entry = {
      ...rally(1),
      away: { action: "reception-fault" as const },
    };

    expect(() => planEntryUpserts(emptySet, [{ entry, at }], "p1")).toThrow(
      expect.objectContaining({ reason: GameReason.RALLY_NOT_ALLOWED }),
    );
  });

  it("drops a side the edit no longer names", () => {
    const ownFault: EntryContent = {
      type: EntryType.RALLY,
      id: "rally-1",
      seq: 1,
      home: { action: "attack-fault", gamePlayerId: "a" },
    };
    const result = planEntryUpserts(
      setOf({ ...ownFault, away: { action: "block-point" } }),
      [{ entry: ownFault, at: later }],
      "p2",
    );

    if ("invalid" in result) throw new Error("expected a set");
    expect(result.set.entries[0]).not.toHaveProperty("away");
  });

  it("refuses a starting lineup that invalidates a recorded substitution", () => {
    const changed: SetLineups = {
      home: {
        ...lineup(),
        starting: lineup().starting.filter((p) => p.gamePlayerId !== "a"),
      },
    };
    const result = planEntryUpserts(
      { startingLineups: changed, entries: [stored(sub(1, "a", "x"))] },
      [{ entry: rally(2), at }],
      "p1",
    );
    expect(result).toMatchObject({
      invalid: { substitutionId: "sub-1", scoreBefore: { home: 0, away: 0 } },
    });
  });

  it.each([
    ["id", { ...rally(1), id: undefined }],
    ["seq", { ...rally(1), seq: undefined }],
  ])("rejects a write lacking its %s", (_, entry) => {
    const run = () =>
      planEntryUpserts(
        emptySet,
        [{ entry: entry as unknown as EntryContent, at }],
        "p1",
      );
    expect(run).toThrow(ValidationError);
    try {
      run();
    } catch (error) {
      expect((error as ValidationError).reason).toBe(
        CommonReason.INVALID_INPUT,
      );
    }
  });
});

const starting: SetLineups = { home: lineup() };

const write = (...entries: EntryContent[]) =>
  upsertEntries(
    { startingLineups: starting, entries: [] as EntryContent[] },
    entries,
  );

const lineupsOf = (...entries: EntryContent[]) => {
  const result = write(...entries);
  if ("invalid" in result) throw new Error("expected a set");
  return currentLineups(result.set);
};

describe("the current lineup", () => {
  it("marks both players of a substitution with its seq", () => {
    const lineups = lineupsOf(sub(1, "a", "x"));

    expect(lineups.home.starting[0]).toMatchObject({
      gamePlayerId: "x",
      sub: { gamePlayerId: "a", entryIndex: { in: 1 } },
    });
    expect(lineups.home.substitutes[0]).toMatchObject({
      gamePlayerId: "a",
      sub: { gamePlayerId: "x", entryIndex: { in: 1 } },
    });
  });

  it("records the swap back as out, and keeps seq 0 distinguishable", () => {
    const lineups = lineupsOf(sub(0, "a", "x"), sub(3, "x", "a"));

    expect(lineups.home.starting[0]).toMatchObject({
      gamePlayerId: "a",
      sub: { gamePlayerId: "x", entryIndex: { in: 0, out: 3 } },
    });
  });

  it("recomputes from the starting lineup after a past substitution changes", () => {
    const withXOnCourt = write(sub(0, "a", "x"));
    if ("invalid" in withXOnCourt) throw new Error("expected a set");

    const edited = upsertEntries(withXOnCourt.set, [sub(0, "a", "y")]);

    expect(onCourt(edited.set)).toEqual(["y", "b", "c", "d", "e", "f"]);
  });

  it("names the first substitution in seq order that cannot apply", () => {
    const result = write(sub(2, "a", "x"), sub(1, "x", "y"), sub(3, "q", "y"));

    expect(result).toMatchObject({ invalid: { substitutionId: "sub-1" } });
  });

  it("passes over a substitution that does not fit and applies the later ones", () => {
    const entries = [sub(0, "q", "x"), sub(1, "a", "x"), sub(2, "b", "y")];

    expect(onCourt({ startingLineups: starting, entries })).toEqual([
      "x",
      "y",
      "c",
      "d",
      "e",
      "f",
    ]);
  });

  it("refuses a substitution whose incoming player is already on court", () => {
    expect(write(sub(0, "a", "b"))).toMatchObject({
      invalid: { substitutionId: "sub-0" },
    });
  });

  it("refuses a substitution on a side that has no lineup", () => {
    const away = { ...sub(0, "a", "x"), team: "away" as const };

    expect(write(away)).toMatchObject({ invalid: { substitutionId: "sub-0" } });
  });

  it("leaves liberos and the starting lineups themselves untouched", () => {
    const lineups = lineupsOf(sub(0, "a", "x"));

    expect(lineups.home.liberos).toEqual(starting.home.liberos);
    expect(onCourt({ startingLineups: starting, entries: [] })).toEqual([
      "a",
      "b",
      "c",
      "d",
      "e",
      "f",
    ]);
  });
});
