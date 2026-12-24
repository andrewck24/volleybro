import type { IGameRepository } from "@/applications/repositories/game.repository.interface";
import type { Game } from "@/entities/game";
import { Position } from "@/entities/team";
import type { Lineup } from "@/entities/team";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";

export const oid = () => randomBytes(12).toString("hex");

const emptyTeam = (
  name: string,
  players: Game["teams"]["home"]["players"],
) => ({
  id: oid(),
  name,
  players,
  staffs: [],
});

export const lineupFor = (playerIds: string[]): Lineup => ({
  options: { liberoReplaceMode: 0, liberoReplacePosition: Position.NONE },
  starting: playerIds.slice(0, 6).map((id, i) => ({
    id,
    position: [
      Position.OH,
      Position.MB,
      Position.OP,
      Position.OH,
      Position.MB,
      Position.S,
    ][i],
  })),
  liberos: [],
  substitutes: [],
});

export interface SeededGame {
  gameId: string;
  teamId: string;
  playerIds: string[];
  lineup: Lineup;
}

export const seedGame = async ({
  includeNullIdPlayer = false,
  playerCount = 6,
}: {
  includeNullIdPlayer?: boolean;
  playerCount?: number;
} = {}): Promise<SeededGame> => {
  const repo = container.get<IGameRepository>(TYPES.GameRepository);
  const teamId = oid();
  const playerIds = Array.from({ length: playerCount }, oid);
  const players = playerIds.map((id, i) => ({
    id,
    name: `Player ${i + 1}`,
    number: i + 1,
  }));
  if (includeNullIdPlayer) {
    players.push({
      id: null as unknown as string,
      name: "Unlinked",
      number: 99,
    });
  }

  const game = await repo.create({
    result: null,
    teamId,
    info: { scoring: { setCount: 3, targetScore: 25, decidingSetPoints: 15 } },
    teams: {
      home: emptyTeam("Home", players),
      away: emptyTeam("Away", []),
    },
    sets: [],
  } as Omit<Game, "id">);

  return { gameId: game.id, teamId, playerIds, lineup: lineupFor(playerIds) };
};

export const readRawGame = (gameId: string) =>
  mongoose.connection
    .collection("games")
    .findOne({ _id: new mongoose.Types.ObjectId(gameId) });
