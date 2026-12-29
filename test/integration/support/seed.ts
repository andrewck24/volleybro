import type { Game, SetLineup } from "@/entities/game";
import { Position, type Lineup } from "@/entities/team";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { GameRepositoryImpl } from "@/infrastructure/db/repositories";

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

const POSITIONS = [
  Position.OH,
  Position.MB,
  Position.OP,
  Position.OH,
  Position.MB,
  Position.S,
];

const starters = (playerIds: string[]) =>
  playerIds.slice(0, 6).map((id, i) => ({ id, position: POSITIONS[i] }));

const emptyLineup = {
  options: {
    liberoReplaceMode: 0 as const,
    liberoReplacePosition: Position.NONE as const,
  },
  liberos: [],
  substitutes: [],
};

export const teamLineupFor = (playerIds: string[]): Lineup => ({
  ...emptyLineup,
  starting: starters(playerIds),
});

export const lineupFor = (gamePlayerIds: string[]): SetLineup => ({
  ...emptyLineup,
  starting: starters(gamePlayerIds).map(({ id, position }) => ({
    gamePlayerId: id,
    position,
  })),
});

export interface SeededGame {
  gameId: string;
  teamId: string;
  playerIds: string[];
  lineup: SetLineup;
}

export const seedGame = async ({
  includeUnlinkedPlayer = false,
  playerCount = 6,
}: {
  includeUnlinkedPlayer?: boolean;
  playerCount?: number;
} = {}): Promise<SeededGame> => {
  const repo = new GameRepositoryImpl();
  const teamId = oid();
  const playerIds = Array.from({ length: playerCount }, oid);
  const players: NonNullable<Game["teams"]["home"]["players"]> = playerIds.map(
    (id, i) => ({
      id,
      playerId: id,
      name: `Player ${i + 1}`,
      number: i + 1,
    }),
  );
  if (includeUnlinkedPlayer) {
    players.push({ id: oid(), name: "Unlinked", number: 99 });
  }

  const game = await repo.create({
    result: null,
    teamId,
    info: {
      format: { maxSets: 3, targetScore: 25, decidingSetTargetScore: 15 },
    },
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
