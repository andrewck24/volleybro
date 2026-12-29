import { EntryType } from "@/entities/game";
import { GameReason } from "@/entities/errors";
import { PUT as recordEntries } from "@/app/api/games/[gameId]/sets/entries/route";
import { POST as createSet } from "@/app/api/games/[gameId]/sets/route";
import { useFakeAuth } from "../support/auth";
import { callRoute } from "../support/request";
import { oid, seedGame, type SeededGame } from "../support/seed";
import { GameRepositoryImpl } from "@/infrastructure/db/repositories";

const recordedAt = "2026-03-01T10:00:00.000Z";
const editedAt = "2026-03-01T10:05:00.000Z";

const scorer = oid();
const rally = {
  type: EntryType.RALLY,
  id: "entry-1",
  seq: 0,
  at: recordedAt,
  home: { action: "attack-point", gamePlayerId: scorer },
  away: { action: "block-fault" },
};
const editedFault = { action: "defense-fault" };

const options = { serve: "home", time: { start: "10:00", end: "" } };

describe("PUT /api/games/:id/sets/entries", () => {
  let seeded: SeededGame;

  beforeEach(async () => {
    useFakeAuth();
    seeded = await seedGame({ includeUnlinkedPlayer: true });
  });

  const repo = () => new GameRepositoryImpl();

  it("creates the first set, persists it, then records a rally", async () => {
    const created = await callRoute(createSet, {
      gameId: seeded.gameId,
      method: "POST",
      query: { si: 0 },
      body: { lineup: seeded.lineup, options, targetScore: 25 },
    });
    expect(created.status).toBe(201);

    const afterSet = await repo().findById(seeded.gameId);
    expect(afterSet!.sets).toHaveLength(1);

    const res = await callRoute(recordEntries, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: 0 },
      body: [rally],
    });

    expect(res.status).toBe(200);
    const afterRally = await repo().findById(seeded.gameId);
    expect(afterRally!.sets[0]!.entries).toHaveLength(1);
    expect(afterRally!.sets[0]!.entries[0]).toMatchObject({
      id: rally.id,
      seq: rally.seq,
    });
  });

  it("returns 404 SET_NOT_FOUND for a set index that does not exist", async () => {
    const res = await callRoute(recordEntries, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: 0 },
      body: [rally],
    });
    expect(res.status).toBe(404);
    expect((res.json as { reason?: string }).reason).toBe(
      GameReason.SET_NOT_FOUND,
    );
  });

  describe("who recorded and who edited", () => {
    const recorder = oid();
    const editor = oid();
    const sendRally = (body: unknown) =>
      callRoute(recordEntries, {
        gameId: seeded.gameId,
        method: "PUT",
        query: { si: 0 },
        body: [body],
      });
    const storedRally = async () =>
      (await repo().findById(seeded.gameId))!.sets[0]!.entries[0]!;

    beforeEach(async () => {
      const created = await callRoute(createSet, {
        gameId: seeded.gameId,
        method: "POST",
        query: { si: 0 },
        body: { lineup: seeded.lineup, options, targetScore: 25 },
      });
      expect(created.status).toBe(201);
      useFakeAuth({ playerId: recorder });
    });

    it("stamps the sender's player and the client's time on a new entry", async () => {
      expect((await sendRally(rally)).status).toBe(200);

      const stored = await storedRally();
      expect(stored.recordedBy).toBe(recorder);
      expect(stored.recordedAt).toEqual(new Date(recordedAt));
      expect(stored.editedBy).toBeUndefined();
      expect(stored.editedAt).toBeUndefined();
    });

    it("writes nothing when the recorder resends the creation", async () => {
      await sendRally(rally);
      const before = await storedRally();

      expect((await sendRally(rally)).status).toBe(200);

      expect(await storedRally()).toEqual(before);
      expect(
        (await repo().findById(seeded.gameId))!.sets[0]!.entries,
      ).toHaveLength(1);
    });

    it("records the editor and keeps the original recorder and time", async () => {
      await sendRally(rally);
      useFakeAuth({ playerId: editor });

      const edited = {
        ...rally,
        at: editedAt,
        away: editedFault,
      };
      expect((await sendRally(edited)).status).toBe(200);

      const stored = await storedRally();
      expect(
        (await repo().findById(seeded.gameId))!.sets[0]!.entries,
      ).toHaveLength(1);
      expect(stored).toMatchObject({
        home: { action: "attack-point", gamePlayerId: scorer },
        away: editedFault,
        recordedBy: recorder,
        editedBy: editor,
      });
      expect(stored.recordedAt).toEqual(new Date(recordedAt));
      expect(stored.editedAt).toEqual(new Date(editedAt));
    });

    it("leaves the result unchanged when an edit is resent", async () => {
      await sendRally(rally);
      useFakeAuth({ playerId: editor });
      const edited = {
        ...rally,
        at: editedAt,
        away: editedFault,
      };
      await sendRally(edited);
      const before = await storedRally();

      expect((await sendRally(edited)).status).toBe(200);

      expect(await storedRally()).toEqual(before);
    });

    it.each([
      [
        "a pair no rally can have",
        {
          home: { action: "serve-point", gamePlayerId: scorer },
          away: { action: "block-fault" },
        },
      ],
      [
        "our action without its player",
        { home: { action: "attack-point" }, away: undefined },
      ],
      [
        "a rotation fault that names a player",
        {
          home: { action: "rotation-fault", gamePlayerId: scorer },
          away: undefined,
        },
      ],
    ])("refuses %s with a 400 and stores nothing", async (_, sides) => {
      const response = await sendRally({ ...rally, ...sides });

      expect(response).toMatchObject({
        status: 400,
        json: { reason: GameReason.RALLY_NOT_ALLOWED },
      });
      const stored = await repo().findById(seeded.gameId);
      expect(stored!.sets[0]!.entries).toEqual([]);
    });

    it("refuses an edit that changes which side won with a 400 and leaves the rally as recorded", async () => {
      await sendRally(rally);
      useFakeAuth({ playerId: editor });
      const before = await storedRally();

      const response = await sendRally({
        ...rally,
        at: editedAt,
        home: { action: "attack-fault", gamePlayerId: scorer },
        away: undefined,
      });

      expect(response.status).toBe(400);
      expect((response.json as { reason?: string }).reason).toBe(
        GameReason.ENTRY_WINNER_CHANGED,
      );
      expect(await storedRally()).toEqual(before);
    });

    it("does not let a delayed creation resend overwrite another member's edit", async () => {
      await sendRally(rally);
      useFakeAuth({ playerId: editor });
      await sendRally({
        ...rally,
        at: editedAt,
        away: editedFault,
      });
      const before = await storedRally();
      useFakeAuth({ playerId: recorder });

      expect((await sendRally(rally)).status).toBe(200);

      expect(await storedRally()).toEqual(before);
    });
  });
});
