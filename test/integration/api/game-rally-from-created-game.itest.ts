import { EntryType, MoveType } from "@/entities/game";
import { POST as createGame } from "@/app/api/games/route";
import { POST as createSet } from "@/app/api/games/[gameId]/sets/route";
import { PUT as recordEntries } from "@/app/api/games/[gameId]/sets/entries/route";
import {
  newGameBody,
  newGameFormDefaults,
} from "@/lib/features/game/new-game-form";
import { withLineupPlayerRemoved } from "@/lib/features/team/lineup";
import { NextRequest } from "next/server";
import { useFakeAuth } from "../support/auth";
import { callRoute } from "../support/request";
import { teamLineupFor, oid } from "../support/seed";
import { GameRepositoryImpl } from "@/infrastructure/db/repositories";

const options = { serve: "home", time: { start: "10:00", end: "" } };

const postGame = async (teamId: string, body: unknown) => {
  const res = await createGame(
    new NextRequest(`http://localhost/api/games?ti=${teamId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
};

describe("real recording flow: create game -> create set 0 -> first rally", () => {
  beforeEach(() => useFakeAuth());

  const repo = () => new GameRepositoryImpl();

  it("starts a set and records its first rally after a match-only player change", async () => {
    const teamId = oid();
    const playerIds = Array.from({ length: 8 }, oid);

    const added = playerIds[6]!;
    const lineup = {
      ...withLineupPlayerRemoved(teamLineupFor(playerIds), "starting", 1),
      substitutes: [{ id: added }],
    };
    const gameId = await postGame(
      teamId,
      newGameBody({
        info: newGameFormDefaults("Home"),
        teamId,
        players: playerIds.slice(0, 7).flatMap((id, i) =>
          i === 1
            ? []
            : [
                {
                  id,
                  name: `Player ${i + 1}`,
                  number: i + 1,
                  list: id === added ? "substitutes" : "starting",
                },
              ],
        ),
        lineup,
      }),
    );

    const persisted = await repo().findById(gameId);
    const saved = persisted!.teams.home.lineup!;
    const enrolled = persisted!.teams.home.players!;
    expect(enrolled.map(({ playerId }) => playerId)).toEqual(
      playerIds.slice(0, 7).filter((_, index) => index !== 1),
    );
    const enrolledAs = (teamPlayerId: string) =>
      enrolled.find(({ playerId }) => playerId === teamPlayerId)!.id;
    expect(playerIds).not.toContain(enrolledAs(added));
    expect(saved.starting.map(({ gamePlayerId }) => gamePlayerId)).toEqual(
      playerIds
        .slice(0, 6)
        .map((id, index) => (index === 1 ? null : enrolledAs(id))),
    );
    const starting = saved.starting.map((entry, index) =>
      index === 1 ? { ...entry, gamePlayerId: enrolledAs(added) } : entry,
    );
    const setRes = await callRoute(createSet, {
      gameId,
      method: "POST",
      query: { si: 0 },
      body: {
        lineup: { ...saved, starting, substitutes: [] },
        options,
        targetScore: 25,
      },
    });
    expect(setRes.status).toBe(201);

    const draft = {
      type: EntryType.RALLY,
      id: "entry-1",
      seq: 0,
      at: new Date().toISOString(),
      win: true,
      home: {
        score: 1,
        type: MoveType.ATTACK,
        num: 0,
        player: { id: enrolledAs(playerIds[0]!), zone: 4 },
      },
      away: {
        score: 0,
        type: MoveType.ATTACK,
        num: 1,
        player: { id: "", zone: 0 },
      },
    };

    const rallyRes = await callRoute(recordEntries, {
      gameId,
      method: "PUT",
      query: { si: 0 },
      body: [draft],
    });
    expect(rallyRes.status).toBe(200);
  });

  it.each([
    [
      "25 as the target of a single-set match",
      { maxSets: 1 },
      { maxSets: 1, targetScore: 25, decidingSetTargetScore: 15 },
    ],
    [
      "the chosen format and targets",
      { maxSets: 5, targetScore: 21, decidingSetTargetScore: 11 },
      { maxSets: 5, targetScore: 21, decidingSetTargetScore: 11 },
    ],
  ] as const)(
    "stores %s from the new-match form",
    async (_label, chosen, stored) => {
      const teamId = oid();
      const playerIds = Array.from({ length: 6 }, oid);
      const defaults = newGameFormDefaults("Home");
      const gameId = await postGame(
        teamId,
        newGameBody({
          info: { ...defaults, format: { ...defaults.format, ...chosen } },
          teamId,
          players: playerIds.map((id, i) => ({
            id,
            name: `Player ${i + 1}`,
            number: i + 1,
            list: "starting",
          })),
          lineup: teamLineupFor(playerIds),
        }),
      );

      const { format } = (await repo().findById(gameId))!.info;

      expect(format).toEqual(stored);
    },
  );
});
