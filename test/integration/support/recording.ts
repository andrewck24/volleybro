import type { NewSetConfirmation } from "@/entities/result-command";
import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import { PUT as recordEntries } from "@/app/api/games/[gameId]/sets/entries/route";
import { POST as createSet } from "@/app/api/games/[gameId]/sets/route";
import { EntryType, MoveType } from "@/entities/game";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { callRoute } from "./request";
import type { SeededGame } from "./seed";

type Score = [home: number, away: number];

export const storedGame = async ({ gameId }: SeededGame) =>
  (await container
    .get<IGameRepository>(TYPES.GameRepository)
    .findById(gameId))!;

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

export const recordRally = async (
  { gameId }: SeededGame,
  setIndex: number,
  [home, away]: Score,
  seq = 0,
) => {
  const res = await callRoute(recordEntries, {
    gameId,
    method: "PUT",
    query: { si: setIndex },
    body: [
      {
        type: EntryType.RALLY,
        id: `set-${setIndex}-rally-${seq}`,
        seq,
        at: "2026-03-01T10:00:00.000Z",
        win: home > away,
        home: { score: home, type: MoveType.ATTACK, num: 0 },
        away: { score: away, type: MoveType.ATTACK, num: 0 },
      },
    ],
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
  await recordRally(seeded, setIndex, score);
};

export const playSets = async (seeded: SeededGame, ...scores: Score[]) => {
  for (const [setIndex, score] of scores.entries())
    await playSet(seeded, setIndex, score);
};
