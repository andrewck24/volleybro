import {
  EntryType,
  type EntryWrite,
  type Game,
  type Set,
} from "@/entities/game";
import { createRecordedSubstitution } from "@test/support/fixtures/entries";
import { ralliesTo } from "@test/support/fixtures/rallies";
import { Game as GameModel } from "@/infrastructure/db/mongoose/schemas/game";
import { byScore } from "@test/support/fixtures/results";
import { Types } from "mongoose";
import { oid } from "../support/seed";
import { GameRepositoryImpl } from "@/infrastructure/db/repositories";

const games = () => new GameRepositoryImpl();

const createGame = (teamId: string, name: string) =>
  games().create({
    result: null,
    teamId,
    info: {
      name,
      format: { maxSets: 3, targetScore: 25, decidingSetTargetScore: 15 },
    },
    teams: {
      home: {
        id: oid(),
        name: `${name} home`,
        nickname: "海風",
        players: [],
        staffs: [],
      },
      away: {
        id: oid(),
        name: `${name} away`,
        nickname: "山城",
        players: [],
        staffs: [],
      },
    },
    sets: [],
  } as unknown as Omit<Game, "id">);

describe("game summaries", () => {
  const teamId = oid();
  const names = (data: { info: { name?: string } }[]) =>
    data.map((summary) => summary.info.name);

  it("reads each set's final score and counts the sets each side won", async () => {
    const game = await createGame(teamId, "Match");
    const lineup = { starting: [], liberos: [], substitutes: [] };
    const lineups = { home: lineup };
    const finals: [home: number, away: number][] = [
      [25, 0],
      [18, 25],
      [25, 23],
    ];
    for (const [setIndex, [home, away]] of finals.entries()) {
      const ref = { gameId: game.id, setIndex };
      await games().addSet(ref, {
        result: null,
        targetScore: 25,
        startingLineups: lineups,
        options: { serve: "home", time: { start: "10:00", end: "" } },
        entries: [],
      } as unknown as Set);
      await games().upsertEntries(
        ref,
        ralliesTo(home, away).map((entry) => ({
          entry,
          at: new Date("2026-03-01T10:00:00Z"),
        })),
        oid(),
      );
      await games().completeSet(ref);
    }

    const { data } = await games().findGameSummaries(teamId);

    expect(data).toHaveLength(1);
    expect(data[0]!.teams.home).toMatchObject({
      name: "Match home",
      nickname: "海風",
      sets: 2,
      scores: [25, 18, 25],
    });
    expect(data[0]!.teams.away).toMatchObject({
      nickname: "山城",
      sets: 1,
      scores: [0, 25, 23],
    });
  });

  it("counts a rally of one side for the side that won it, and no other entry", async () => {
    const game = await createGame(teamId, "One side");
    const ref = { gameId: game.id, setIndex: 0 };
    const [starter, bench] = [oid(), oid()];
    await games().addSet(ref, {
      result: null,
      targetScore: 25,
      startingLineups: {
        home: {
          starting: [{ gamePlayerId: starter }],
          liberos: [],
          substitutes: [{ gamePlayerId: bench }],
        },
      },
      options: { serve: "home", time: { start: "10:00", end: "" } },
      entries: [],
    } as unknown as Set);
    const sides = [
      { home: { action: "attack-point", gamePlayerId: oid() } },
      { away: { action: "attack-point" } },
      { away: { action: "serve-fault" } },
      { away: { action: "rotation-fault" } },
      { away: { action: "penalty" } },
      { home: { action: "serve-fault", gamePlayerId: oid() } },
      { home: { action: "rotation-fault" } },
    ];
    const entries = [
      ...sides.map((side, seq) => ({
        type: EntryType.RALLY,
        id: `rally-${seq}`,
        seq,
        ...side,
      })),
      createRecordedSubstitution({
        seq: sides.length,
        players: { in: bench, out: starter },
      }),
    ];
    await games().upsertEntries(
      ref,
      entries.map((entry) => ({
        entry,
        at: new Date("2026-03-01T10:00:00Z"),
      })) as EntryWrite[],
      oid(),
    );

    const [summary] = (await games().findGameSummaries(teamId)).data;

    expect(summary!.teams.home.scores).toEqual([4]);
    expect(summary!.teams.away.scores).toEqual([3]);
  });

  it("marks a match ended before the score decided it", async () => {
    const game = await createGame(teamId, "Cut short");
    const lineup = { starting: [], liberos: [], substitutes: [] };
    const ref = { gameId: game.id, setIndex: 0 };
    await games().addSet(ref, {
      result: null,
      targetScore: 25,
      startingLineups: { home: lineup },
      options: { serve: "home", time: { start: "10:00", end: "" } },
      entries: [],
    } as unknown as Set);
    await games().upsertEntries(
      ref,
      ralliesTo(12, 8).map((entry) => ({
        entry,
        at: new Date("2026-03-01T10:00:00Z"),
      })),
      oid(),
    );

    expect((await games().findGameSummaries(teamId)).data[0]!.isEarly).toBe(
      false,
    );

    await games().changeMatchResult(game.id, {
      expected: { sets: [null], match: null },
      requested: { winner: "home", sets: [{ setIndex: 0, winner: "home" }] },
    });

    const [summary] = (await games().findGameSummaries(teamId)).data;
    expect(summary).toMatchObject({
      isEarly: true,
      result: { winner: "home", endedBy: "manual" },
    });
  });

  it("counts the sets won from stored results, and no score for a set without a rally", async () => {
    const lineup = { home: { starting: [], liberos: [], substitutes: [] } };
    await GameModel.collection.insertOne({
      teamId: new Types.ObjectId(teamId),
      info: { name: "Unscored", format: { maxSets: 3 } },
      teams: { home: {}, away: {} },
      sets: [true, true, false].map((isWon) => ({
        result: byScore(isWon),
        startingLineups: lineup,
        entries: [],
      })),
    });

    const [summary] = (await games().findGameSummaries(teamId)).data;

    expect(summary).toMatchObject({
      result: null,
      teams: {
        home: { sets: 2, scores: [null, null, null] },
        away: { sets: 1, scores: [null, null, null] },
      },
    });
  });

  it("lists the team's games newest first, one page at a time", async () => {
    await createGame(teamId, "First");
    await createGame(teamId, "Second");
    await createGame(teamId, "Third");
    await createGame(oid(), "Someone else's");

    const firstPage = await games().findGameSummaries(teamId, { limit: 2 });
    expect(names(firstPage.data)).toEqual(["Third", "Second"]);
    expect(firstPage.hasMore).toBe(true);
    expect(firstPage.lastId).toBe(firstPage.data[1]!.id);

    const lastPage = await games().findGameSummaries(teamId, {
      limit: 2,
      lastId: firstPage.lastId,
    });
    expect(names(lastPage.data)).toEqual(["First"]);
    expect(lastPage.hasMore).toBe(false);

    const beyond = await games().findGameSummaries(teamId, {
      limit: 2,
      lastId: lastPage.lastId,
    });
    expect(beyond.data).toEqual([]);
    expect(beyond.lastId).toBe(lastPage.lastId);
  });

  it("reports no further page when the page holds exactly the games left", async () => {
    await createGame(teamId, "First");
    await createGame(teamId, "Second");

    const page = await games().findGameSummaries(teamId, { limit: 2 });

    expect(page.data).toHaveLength(2);
    expect(page.hasMore).toBe(false);
  });
});
