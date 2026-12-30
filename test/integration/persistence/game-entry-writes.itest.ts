import { GameReason } from "@/entities/errors";
import type { Entry } from "@/entities/game";
import { createRecordedRally } from "@test/support/fixtures/entries";
import { POST as createSet } from "@/app/api/games/[gameId]/sets/route";
import { Types } from "mongoose";
import { PUT as changeTarget } from "@/app/api/games/[gameId]/sets/target/route";
import { useFakeAuth } from "../support/auth";
import { callRoute } from "../support/request";
import { beforeNextBulkWrite } from "../support/race";
import { endMatch, playSets, storedGame } from "../support/recording";
import { oid, readRawGame, seedGame, type SeededGame } from "../support/seed";
import { GameRepositoryImpl } from "@/infrastructure/db/repositories";

const scorer = oid();
const otherScorer = oid();

const rally = (id: string, seq: number, gamePlayerId = scorer): Entry =>
  createRecordedRally({
    id,
    seq,
    home: { action: "attack-point", gamePlayerId },
  });

const operator = oid();
const recordedAt = new Date("2026-03-01T10:00:00.000Z");
const editedAt = new Date("2026-03-01T10:05:00.000Z");

const options = { serve: "home", time: { start: "10:00", end: "" } };

describe("identity-keyed entry writes", () => {
  let seeded: SeededGame;
  const repo = () => new GameRepositoryImpl();
  const write = (
    ref: { gameId: string; setIndex: number },
    entries: Entry[],
    at = recordedAt,
  ) =>
    repo().upsertEntries(
      ref,
      entries.map((entry) => ({ entry, at })),
      operator,
    );

  beforeEach(async () => {
    useFakeAuth();
    seeded = await seedGame();
    const created = await callRoute(createSet, {
      gameId: seeded.gameId,
      method: "POST",
      query: { si: 0 },
      body: { lineup: seeded.lineup, options, targetScore: 25 },
    });
    expect(created.status).toBe(201);
  });

  it("stores only what the rally says, without a key for an absent side or player", async () => {
    await write({ gameId: seeded.gameId, setIndex: 0 }, [
      createRecordedRally({
        id: "entry-1",
        seq: 0,
        home: undefined,
        away: { action: "serve-fault" },
      } as never),
    ]);

    expect((await readRawGame(seeded.gameId))!.sets[0].entries).toEqual([
      {
        type: "Rally",
        id: "entry-1",
        seq: 0,
        away: { action: "serve-fault" },
        recordedBy: new Types.ObjectId(operator),
        recordedAt,
      },
    ]);
  });

  it("drops the side an edit leaves out", async () => {
    const ref = { gameId: seeded.gameId, setIndex: 0 };
    const fault = {
      ...rally("entry-1", 0),
      home: { action: "attack-fault", gamePlayerId: scorer },
    };
    await write(ref, [{ ...fault, away: { action: "block-point" } } as Entry]);

    await write(ref, [{ ...fault, away: undefined } as Entry], editedAt);

    const [stored] = (await readRawGame(seeded.gameId))!.sets[0].entries;
    expect(stored).toHaveProperty("home.action", "attack-fault");
    expect(stored).not.toHaveProperty("away");
  });

  it("keeps the edit when a create and an edit of one id share a batch", async () => {
    const written = await repo().upsertEntries(
      { gameId: seeded.gameId, setIndex: 0 },
      [
        { entry: rally("entry-1", 0), at: recordedAt },
        { entry: rally("entry-1", 0, otherScorer), at: editedAt },
      ],
      operator,
    );

    const { entries } = written.sets[0]!;
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      home: { gamePlayerId: otherScorer },
      recordedBy: operator,
      editedBy: operator,
      editedAt,
    });
    expect(entries[0]!.recordedAt).toEqual(recordedAt);
  });

  it("re-classifies a create that lost a race to another create instead of dropping it", async () => {
    const ref = { gameId: seeded.gameId, setIndex: 0 };
    const other = oid();
    const instance = repo();
    await instance.upsertEntries(
      ref,
      [{ entry: rally("entry-1", 0), at: recordedAt }],
      other,
    );
    const internals = instance as unknown as {
      findSet: (ref: unknown) => Promise<object>;
    };
    const set = await internals.findSet(ref);
    vi.spyOn(internals, "findSet").mockResolvedValueOnce({
      ...set,
      entries: [],
    });

    const written = await instance.upsertEntries(
      ref,
      [{ entry: rally("entry-1", 0, otherScorer), at: editedAt }],
      operator,
    );

    const { entries } = written.sets[0]!;
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      home: { gamePlayerId: otherScorer },
      recordedBy: other,
      editedBy: operator,
      editedAt,
    });
  });

  it("refuses a new winner for the last rally of a finished set after another recorder added a rally", async () => {
    const played = await seedGame();
    await playSets(played, [25, 23]);
    const ref = { gameId: played.gameId, setIndex: 0 };
    const instance = repo();
    const internals = instance as unknown as {
      findSet: (ref: unknown) => Promise<object>;
    };
    const finished = await internals.findSet(ref);
    const wonByAway = (id: string, seq: number) =>
      createRecordedRally({
        id,
        seq,
        home: undefined,
        away: { action: "attack-point" },
      } as never);
    await write(ref, [wonByAway("set-0-e49", 48)]);
    vi.spyOn(internals, "findSet").mockResolvedValueOnce(finished);

    await expect(
      instance.upsertEntries(
        ref,
        [{ entry: wonByAway("set-0-e48", 47), at: editedAt }],
        operator,
      ),
    ).rejects.toMatchObject({ reason: GameReason.ENTRY_WINNER_CHANGED });

    const { entries } = (await readRawGame(played.gameId))!.sets[0];
    expect(entries[47]).toHaveProperty("home");
  });

  it("stores a lower-sequence entry ahead of a higher one that arrived first", async () => {
    await write({ gameId: seeded.gameId, setIndex: 0 }, [rally("entry-8", 8)]);

    const written = await write({ gameId: seeded.gameId, setIndex: 0 }, [
      rally("entry-7", 7),
    ]);

    expect(written.sets[0]!.entries.map((e) => e.id)).toEqual([
      "entry-7",
      "entry-8",
    ]);
  });

  it("keeps both entries when two different identities are written concurrently", async () => {
    await Promise.all([
      write({ gameId: seeded.gameId, setIndex: 0 }, [rally("entry-a", 0)]),
      write({ gameId: seeded.gameId, setIndex: 0 }, [rally("entry-b", 1)]),
    ]);

    const persisted = await repo().findById(seeded.gameId);
    expect(persisted!.sets[0]!.entries.map((e) => e.id).sort()).toEqual([
      "entry-a",
      "entry-b",
    ]);
  });

  it("rejects an entry the database cannot store without touching the set", async () => {
    await write({ gameId: seeded.gameId, setIndex: 0 }, [rally("entry-1", 0)]);

    await expect(
      write({ gameId: seeded.gameId, setIndex: 0 }, [
        rally("entry-2", 1, "not-an-object-id"),
      ]),
    ).rejects.toMatchObject({ httpStatus: 400 });

    const persisted = await repo().findById(seeded.gameId);
    expect(persisted!.sets[0]!.entries).toHaveLength(1);
    expect(persisted!.sets[0]!.entries[0]).toMatchObject({
      home: { gamePlayerId: scorer },
    });
  });

  it("rejects a new seq for an existing entry without touching the set or its version", async () => {
    const ref = { gameId: seeded.gameId, setIndex: 0 };
    await write(ref, [rally("entry-1", 0)]);
    const before = (await readRawGame(seeded.gameId))!.sets[0];

    await expect(
      write(ref, [rally("entry-1", 3)], editedAt),
    ).rejects.toMatchObject({
      reason: GameReason.ENTRY_SEQ_CHANGED,
      httpStatus: 400,
    });

    const after = (await readRawGame(seeded.gameId))!.sets[0];
    expect(after.ver).toBe(before.ver);
    expect(after.entries).toEqual(before.entries);
  });

  it("reports GAME_NOT_FOUND for a game that does not exist", async () => {
    await expect(
      write({ gameId: oid(), setIndex: 0 }, [rally("entry-1", 0)]),
    ).rejects.toMatchObject({
      reason: GameReason.GAME_NOT_FOUND,
      httpStatus: 404,
    });
  });
});

describe("a last rally that opens a match while another set changes", () => {
  it("writes the results of the match as it is when the entries are stored", async () => {
    useFakeAuth();
    const seeded = await seedGame();
    await playSets(seeded, [25, 23], [25, 20]);
    await endMatch(seeded, { winner: "draw", sets: [] });
    beforeNextBulkWrite(() =>
      callRoute(changeTarget, {
        gameId: seeded.gameId,
        method: "PUT",
        query: { si: 1 },
        body: { expected: 25, requested: 30 },
      }),
    );

    await new GameRepositoryImpl().upsertEntries(
      { gameId: seeded.gameId, setIndex: 0 },
      [
        {
          entry: createRecordedRally({
            id: "set-0-e48",
            seq: 47,
            away: { action: "attack-point" },
          }),
          at: editedAt,
        },
      ],
      operator,
    );

    const { sets } = await storedGame(seeded);
    expect(sets[0]!.entries.at(-1)).not.toHaveProperty("home");
    expect(sets[1]).toMatchObject({ targetScore: 30, result: null });
  });
});
