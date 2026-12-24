import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import { MoveType, Side, type Game, type Set } from "@/entities/game";
import { createRecordedRally } from "@test/support/fixtures/entries";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { Game as GameModel } from "@/infrastructure/db/mongoose/schemas/game";
import { byScore } from "@test/support/fixtures/results";
import { Types } from "mongoose";
import { oid } from "../support/seed";

const games = () => container.get<IGameRepository>(TYPES.GameRepository);

const rally = (seq: number, home: number, away: number) =>
  createRecordedRally({
    id: `rally-${seq}`,
    seq,
    win: home > away,
    home: {
      score: home,
      type: MoveType.ATTACK,
      num: 1,
      player: { id: null, zone: 1 },
    },
    away: {
      score: away,
      type: MoveType.ATTACK,
      num: 1,
      player: { id: null, zone: 1 },
    },
  });

const createGame = (teamId: string, name: string) =>
  games().create({
    result: null,
    teamId,
    info: {
      name,
      scoring: { setCount: 3, targetScore: 25, decidingSetPoints: 15 },
    },
    teams: {
      home: { id: oid(), name: `${name} home`, players: [], staffs: [] },
      away: { id: oid(), name: `${name} away`, players: [], staffs: [] },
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
        lineups,
        options: { serve: Side.HOME, time: { start: "10:00", end: "" } },
        entries: [],
      } as unknown as Set);
      await games().upsertEntries(
        ref,
        [rally(0, 1, 0), rally(1, home, away)].map((entry) => ({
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
      sets: 2,
      scores: [25, 18, 25],
    });
    expect(data[0]!.teams.away).toMatchObject({
      sets: 1,
      scores: [0, 25, 23],
    });
  });

  it("marks a match ended before the score decided it", async () => {
    const game = await createGame(teamId, "Cut short");
    const lineup = { starting: [], liberos: [], substitutes: [] };
    const ref = { gameId: game.id, setIndex: 0 };
    await games().addSet(ref, {
      result: null,
      targetScore: 25,
      startingLineups: { home: lineup },
      lineups: { home: lineup },
      options: { serve: Side.HOME, time: { start: "10:00", end: "" } },
      entries: [],
    } as unknown as Set);
    await games().upsertEntries(
      ref,
      [{ entry: rally(0, 12, 8), at: new Date("2026-03-01T10:00:00Z") }],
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

  it("reads results stored before the result field, unless one is stored, and no score for a set without a rally", async () => {
    const lineup = { home: { starting: [], liberos: [], substitutes: [] } };
    const insert = (name: string, stored: object) =>
      GameModel.collection.insertOne({
        teamId: new Types.ObjectId(teamId),
        info: { name, scoring: { setCount: 3 } },
        teams: { home: {}, away: {} },
        sets: [true, true, false].map((win) => ({
          win,
          startingLineups: lineup,
          entries: [],
        })),
        ...stored,
      });
    await insert("Old", { win: true });
    await insert("Judged again", { win: true, result: null });

    const { data } = await games().findGameSummaries(teamId);

    const unscored = [
      [null, null, null],
      [null, null, null],
    ];
    expect(
      data.map(({ info, result, teams }) => ({
        name: info.name,
        result,
        sets: [teams.home.sets, teams.away.sets],
        scores: [teams.home.scores, teams.away.scores],
      })),
    ).toEqual([
      { name: "Judged again", result: null, sets: [2, 1], scores: unscored },
      { name: "Old", result: byScore(true), sets: [2, 1], scores: unscored },
    ]);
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
