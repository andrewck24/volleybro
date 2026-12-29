import { CommonReason, GameReason, ValidationError } from "@/entities/errors";
import {
  EntryType,
  MoveType,
  Side,
  planEntryUpserts,
  type Entry,
  type EntryContent,
  type SetLineups,
  upsertEntries,
} from "@/entities/game";
import { lineup, onCourt, sub } from "@test/support/fixtures/lineup-writes";

const startingLineups: SetLineups = { home: lineup() };

const detail = (score: number) => ({ score, type: MoveType.ATTACK, num: 1 });

const rally = (
  seq: number,
  home: number,
  away: number,
  win = true,
): EntryContent => ({
  type: EntryType.RALLY,
  id: `rally-${seq}`,
  seq,
  win,
  home: detail(home),
  away: detail(away),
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
      { startingLineups, entries: [rally(2, 1, 1), rally(1, 0, 1)] },
      [{ ...rally(2, 5, 1) }, rally(4, 2, 1)],
    );
    if ("invalid" in result) throw new Error("expected a set");
    expect(result.set.entries.map((e) => [e.id, e.seq])).toEqual([
      ["rally-1", 1],
      ["rally-2", 2],
      ["rally-4", 4],
    ]);
    expect(result.set.entries[1]).toMatchObject({ home: { score: 5 } });
  });

  it("refuses a write that changes the seq of a stored id", () => {
    expect(() =>
      upsertEntries(setOf(rally(1, 0, 1)), [
        stored({ ...rally(1, 0, 1), seq: 3 }),
      ]),
    ).toThrow(
      expect.objectContaining({ reason: GameReason.ENTRY_SEQ_CHANGED }),
    );
  });

  it("returns the refused substitution with the score before it", () => {
    const result = upsertEntries(
      { startingLineups, entries: [rally(1, 3, 2)] },
      [sub(2, "z", "x")],
    );
    expect(result).toMatchObject({
      invalid: { substitutionId: "sub-2", scoreBefore: { home: 3, away: 2 } },
    });
  });

  it("scores a refused substitution before any rally as 0:0", () => {
    const result = upsertEntries(
      { startingLineups, entries: [] as EntryContent[] },
      [sub(1, "z", "x")],
    );
    expect(result).toMatchObject({
      invalid: { substitutionId: "sub-1", scoreBefore: { home: 0, away: 0 } },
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

  it("returns the merged entries and the lineups the set already had when refusing", () => {
    const current = {
      home: { ...lineup(), starting: lineup().starting.slice().reverse() },
    };
    const result = upsertEntries(
      { startingLineups, lineups: current, entries: [rally(3, 1, 0)] },
      [sub(2, "z", "x"), rally(1, 0, 1)],
    );
    if (!("invalid" in result)) throw new Error("expected a refusal");
    expect(result.set.entries.map((e) => e.id)).toEqual([
      "rally-1",
      "sub-2",
      "rally-3",
    ]);
    expect(result.set.lineups).toBe(current);
  });
});

describe("planEntryUpserts", () => {
  it("creates an unknown id, stamping the recorder and the client's action time", () => {
    const result = planEntryUpserts(
      emptySet,
      [{ entry: rally(1, 1, 0), at }],
      "p1",
    );
    if ("invalid" in result) throw new Error("expected a set");
    const created = { ...rally(1, 1, 0), recordedBy: "p1", recordedAt: at };
    expect(result.steps).toEqual([{ id: "rally-1", created }]);
    expect(result.set.entries).toEqual([created]);
  });

  it("takes a resend of the same recorder and instant as no step", () => {
    const set = setOf(rally(1, 1, 0));
    const result = planEntryUpserts(set, [{ entry: rally(1, 1, 0), at }], "p1");
    if ("invalid" in result) throw new Error("expected a set");
    expect(result.steps).toEqual([]);
    expect(result.set.entries).toEqual(set.entries);
  });

  it("takes a resend carrying other content as no step and keeps the stored content and lineups", () => {
    const set = setOf(sub(1, "a", "x"));
    const result = planEntryUpserts(
      set,
      [{ entry: sub(1, "a", "y"), at }],
      "p1",
    );
    if ("invalid" in result) throw new Error("expected a set");
    expect(result.steps).toEqual([]);
    expect(result.set.entries).toEqual(set.entries);
    expect(onCourt(result.set.lineups)).toEqual(["x", "b", "c", "d", "e", "f"]);
  });

  it("keeps the rally and both attributions when someone else resends the recording", () => {
    const original = rally(1, 1, 0);
    const set = {
      ...emptySet,
      entries: [{ ...original, ...record, editedBy: "p2", editedAt: later }],
    };
    const result = planEntryUpserts(set, [{ entry: rally(1, 2, 0), at }], "p3");
    expect(result.set.entries).toEqual(set.entries);
  });

  it("keeps the recorder and stamps the last editor on an edit", () => {
    const set = setOf(rally(1, 1, 0));
    const result = planEntryUpserts(
      set,
      [{ entry: rally(1, 2, 0), at: later }],
      "p2",
    );
    if ("invalid" in result) throw new Error("expected a set");
    const edited = {
      ...rally(1, 2, 0),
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
      setOf(rally(1, 1, 0)),
      [{ entry: { ...rally(1, 2, 0), seq: 2 }, at: later }],
      "p2",
    ],
    [
      "a resend of the same recorder and instant",
      setOf(rally(1, 1, 0)),
      [{ entry: { ...rally(1, 1, 0), seq: 2 }, at }],
      "p1",
    ],
    [
      "an edit after a create in the same batch",
      emptySet,
      [
        { entry: rally(1, 1, 0), at },
        { entry: { ...rally(1, 2, 0), seq: 2 }, at: later },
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
      setOf(rally(1, 1, 0)),
      [{ entry: rally(1, 1, 0, false), at: later }],
    ],
    [
      "a rally created earlier in the same batch",
      emptySet,
      [
        { entry: rally(1, 1, 0), at },
        { entry: rally(1, 1, 0, false), at: later },
      ],
    ],
  ])("rejects an edit of %s that changes the winner", (_, set, writes) => {
    expect(() => planEntryUpserts(set, writes, "p1")).toThrow(
      expect.objectContaining({ reason: GameReason.ENTRY_WINNER_CHANGED }),
    );
  });

  it.each([
    [
      "a stored rally into a substitution",
      setOf(rally(1, 1, 0)),
      [{ entry: { ...sub(1, "a", "x"), id: "rally-1" }, at: later }],
    ],
    [
      "a stored substitution into a rally",
      setOf({ ...sub(1, "a", "x") }),
      [{ entry: { ...rally(1, 1, 0), id: "sub-1" }, at: later }],
    ],
  ])("rejects an edit that turns %s", (_, set, writes) => {
    expect(() => planEntryUpserts(set, writes, "p1")).toThrow(
      expect.objectContaining({ reason: GameReason.ENTRY_TYPE_CHANGED }),
    );
  });

  it("accepts an edit of a rally that keeps the winner", () => {
    const result = planEntryUpserts(
      setOf(rally(1, 1, 0)),
      [{ entry: rally(1, 5, 0), at: later }],
      "p1",
    );
    expect(result).toMatchObject({ steps: [{ id: "rally-1", edited: {} }] });
  });

  it("classifies a later write of an id against the earlier one in the batch", () => {
    const result = planEntryUpserts(
      emptySet,
      [
        { entry: rally(1, 1, 0), at },
        { entry: rally(1, 2, 0), at: later },
      ],
      "p1",
    );
    if ("invalid" in result) throw new Error("expected a set");
    expect(result.steps.map((s) => Object.keys(s))).toEqual([
      ["id", "created"],
      ["id", "edited"],
    ]);
  });

  it("orders the resulting set by seq", () => {
    const result = planEntryUpserts(
      setOf(rally(2, 1, 1)),
      [{ entry: rally(1, 0, 1), at }],
      "p1",
    );
    if ("invalid" in result) throw new Error("expected a set");
    expect(result.set.entries.map((e) => e.seq)).toEqual([1, 2]);
  });

  it("refuses a starting lineup that invalidates a recorded substitution", () => {
    const changed: SetLineups = {
      home: {
        ...lineup(),
        starting: lineup().starting.filter((p) => p.id !== "a"),
      },
    };
    const result = planEntryUpserts(
      { startingLineups: changed, entries: [stored(sub(1, "a", "x"))] },
      [{ entry: rally(2, 1, 0), at }],
      "p1",
    );
    expect(result).toMatchObject({
      invalid: { substitutionId: "sub-1", scoreBefore: { home: 0, away: 0 } },
    });
  });

  it.each([
    ["id", { ...rally(1, 1, 0), id: undefined }],
    ["seq", { ...rally(1, 1, 0), seq: undefined }],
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
  return result.set.lineups;
};

describe("Current lineup recomputation through upsertEntries", () => {
  it("marks both players of a substitution with its seq", () => {
    const lineups = lineupsOf(sub(1, "a", "x"));

    expect(lineups.home.starting[0]).toMatchObject({
      id: "x",
      sub: { id: "a", entryIndex: { in: 1 } },
    });
    expect(lineups.home.substitutes[0]).toMatchObject({
      id: "a",
      sub: { id: "x", entryIndex: { in: 1 } },
    });
  });

  it("records the swap back as out, and keeps seq 0 distinguishable", () => {
    const lineups = lineupsOf(sub(0, "a", "x"), sub(3, "x", "a"));

    expect(lineups.home.starting[0]).toMatchObject({
      id: "a",
      sub: { id: "x", entryIndex: { in: 0, out: 3 } },
    });
  });

  it("recomputes from the starting lineup after a past substitution changes", () => {
    const withXOnCourt = write(sub(0, "a", "x"));
    if ("invalid" in withXOnCourt) throw new Error("expected a set");

    const edited = upsertEntries(withXOnCourt.set, [sub(0, "a", "y")]);

    expect(edited).toMatchObject({
      set: {
        lineups: {
          home: {
            starting: ["y", "b", "c", "d", "e", "f"].map((id) => ({ id })),
          },
        },
      },
    });
  });

  it("names the first substitution in seq order that cannot apply", () => {
    const result = write(sub(2, "a", "x"), sub(1, "x", "y"), sub(3, "q", "y"));

    expect(result).toMatchObject({ invalid: { substitutionId: "sub-1" } });
  });

  it("refuses a substitution whose incoming player is already on court", () => {
    expect(write(sub(0, "a", "b"))).toMatchObject({
      invalid: { substitutionId: "sub-0" },
    });
  });

  it("refuses a substitution on a side that has no lineup", () => {
    const away = { ...sub(0, "a", "x"), team: Side.AWAY };

    expect(write(away)).toMatchObject({ invalid: { substitutionId: "sub-0" } });
  });

  it("leaves liberos and the starting lineups themselves untouched", () => {
    const lineups = lineupsOf(sub(0, "a", "x"));

    expect(lineups.home.liberos).toEqual(starting.home.liberos);
    expect(onCourt(starting)).toEqual(["a", "b", "c", "d", "e", "f"]);
  });
});
