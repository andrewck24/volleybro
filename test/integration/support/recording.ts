import { PUT as putMatchResult } from "@/app/api/games/[gameId]/result/route";
import {
  matchResultExpectation,
  type MatchResultRequest,
  type NewSetConfirmation,
} from "@/entities/game";
import { ralliesTo } from "@test/support/fixtures/rallies";
import { PUT as recordEntries } from "@/app/api/games/[gameId]/sets/entries/route";
import { POST as createSet } from "@/app/api/games/[gameId]/sets/route";
import { callRoute } from "./request";
import type { SeededGame } from "./seed";
import { GameRepositoryImpl } from "@/infrastructure/db/repositories";

type Score = [home: number, away: number];

export const storedGame = async ({ gameId }: SeededGame) =>
  (await new GameRepositoryImpl().findById(gameId))!;

export const endMatch = async (
  seeded: SeededGame,
  requested: MatchResultRequest,
  expected?: unknown,
) =>
  callRoute(putMatchResult, {
    gameId: seeded.gameId,
    method: "PUT",
    body: {
      expected: expected ?? matchResultExpectation(await storedGame(seeded)),
      requested,
    },
  });

export const addSet = (
  { gameId, lineup }: SeededGame,
  setIndex: number,
  targetScore = 25,
  confirmed?: NewSetConfirmation,
) =>
  callRoute(createSet, {
    gameId,
    method: "POST",
    query: { si: setIndex },
    body: { lineup, options: { serve: "home" }, targetScore, confirmed },
  });

export const recordUpTo = async (
  { gameId }: SeededGame,
  setIndex: number,
  score: Score,
) => {
  const res = await callRoute(recordEntries, {
    gameId,
    method: "PUT",
    query: { si: setIndex },
    body: ralliesTo(...score).map(({ type, id, seq, home, away }) => ({
      type,
      id: `set-${setIndex}-${id}`,
      seq,
      at: "2026-03-01T10:00:00.000Z",
      home,
      away,
    })),
  });
  expect(res.status).toBe(200);
  return res.json as { setCompletionConfirmed?: boolean };
};

export const playSet = async (
  seeded: SeededGame,
  setIndex: number,
  score: Score,
  targetScore?: number,
) => {
  expect((await addSet(seeded, setIndex, targetScore)).status).toBe(201);
  await recordUpTo(seeded, setIndex, score);
};

export const playSets = async (seeded: SeededGame, ...scores: Score[]) => {
  for (const [setIndex, score] of scores.entries())
    await playSet(seeded, setIndex, score);
};
