import { PUT as writeEntries } from "@/app/api/games/[gameId]/sets/entries/route";
import { EntryType, MoveType } from "@/entities/game";
import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { useFakeAuth } from "../support/auth";
import { addSet, playSet, recordRally } from "../support/recording";
import { callRoute } from "../support/request";
import { seedGame, type SeededGame } from "../support/seed";

describe("set and match completion", () => {
  let seeded: SeededGame;
  const repo = () => container.get<IGameRepository>(TYPES.GameRepository);

  beforeEach(async () => {
    useFakeAuth();
    seeded = await seedGame();
  });

  it("writes each set's win and decides the match once a side has a majority", async () => {
    await playSet(seeded, 0, [25, 20]);
    await playSet(seeded, 1, [20, 25]);
    await playSet(seeded, 2, [15, 10], 15);

    const game = await repo().findById(seeded.gameId);
    expect(game!.sets[0]!.result?.winner).toBe("home");
    expect(game!.sets[1]!.result?.winner).toBe("away");
    expect(game!.sets[2]!.result?.winner).toBe("home");
    expect(game!.result?.winner).toBe("home");

    const summaries = await repo().findGameSummaries(seeded.teamId);
    const summary = summaries.data.find((s) => s.id === seeded.gameId);
    expect(summary).toMatchObject({
      result: { winner: "home" },
      teams: {
        home: { sets: 2 },
        away: { sets: 1 },
      },
    });
  });

  it("leaves a set undecided until the rally that ends it", async () => {
    await playSet(seeded, 0, [24, 20]);
    expect((await repo().findById(seeded.gameId))!.sets[0]!.result).toBeNull();

    await recordRally(seeded, 0, [25, 20], 1);
    expect(
      (await repo().findById(seeded.gameId))!.sets[0]!.result?.winner,
    ).toBe("home");
  });

  it("stores the missing result without changing the recorder or editor when another member resends", async () => {
    expect((await addSet(seeded, 0)).status).toBe(201);
    const ref = { gameId: seeded.gameId, setIndex: 0 };
    const recorder = "1".repeat(24);
    const editor = "2".repeat(24);
    const sender = "3".repeat(24);
    const at = new Date("2026-03-01T10:00:00.000Z");
    const editedAt = new Date("2026-03-01T10:01:00.000Z");
    const entry = {
      type: EntryType.RALLY as const,
      id: "deciding",
      seq: 0,
      win: true,
      home: { score: 25, type: MoveType.ATTACK, num: 0 },
      away: { score: 20, type: MoveType.ATTACK, num: 0 },
    };
    await repo().upsertEntries(ref, [{ entry, at }], recorder);
    const edited = { ...entry, away: { ...entry.away, score: 21 } };
    await repo().upsertEntries(ref, [{ entry: edited, at: editedAt }], editor);
    expect((await repo().findById(seeded.gameId))!.sets[0]!.result).toBeNull();

    useFakeAuth({ playerId: sender });
    const response = await callRoute(writeEntries, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: 0 },
      body: [{ ...entry, at: at.toISOString() }],
    });
    expect(response).toMatchObject({
      status: 200,
      json: { setCompletionConfirmed: true },
    });
    const set = (await repo().findById(seeded.gameId))!.sets[0]!;
    expect(set.result).toEqual({ winner: "home", endedBy: "score" });
    expect(set.entries).toMatchObject([
      {
        ...edited,
        recordedBy: recorder,
        recordedAt: at,
        editedBy: editor,
        editedAt,
      },
    ]);

    const nextEditAt = new Date("2026-03-01T10:02:00.000Z");
    const edit = await callRoute(writeEntries, {
      gameId: seeded.gameId,
      method: "PUT",
      query: { si: 0 },
      body: [{ ...entry, at: nextEditAt.toISOString() }],
    });
    expect(edit.status).toBe(200);
    const afterEdit = (await repo().findById(seeded.gameId))!.sets[0]!;
    expect(afterEdit.entries).toMatchObject([
      {
        ...entry,
        recordedBy: recorder,
        recordedAt: at,
        editedBy: sender,
        editedAt: nextEditAt,
      },
    ]);
  });

  it("finishes a set at its own target with a two-point lead", async () => {
    await playSet(seeded, 0, [21, 19], 21);
    await playSet(seeded, 1, [21, 20], 21);
    await playSet(seeded, 2, [21, 19], 25);

    const game = await repo().findById(seeded.gameId);
    expect(game!.sets.map((set) => set.result?.winner)).toEqual([
      "home",
      undefined,
      undefined,
    ]);
    expect(game!.sets.map((set) => set.targetScore)).toEqual([21, 21, 25]);
  });

  it("leaves the match undecided while sets are split without a majority", async () => {
    await playSet(seeded, 0, [25, 20]);
    await playSet(seeded, 1, [20, 25]);

    const game = await repo().findById(seeded.gameId);
    expect(game!.sets[0]!.result?.winner).toBe("home");
    expect(game!.sets[1]!.result?.winner).toBe("away");
    expect(game!.result).toBeNull();
  });
});
