import {
  type Game,
  MatchCategory,
  MatchDivision,
  MatchPhase,
  MoveType,
  type Set,
} from "@/entities/game";
import {
  type Player,
  PlayerRole,
  PlayerStatus,
  Position,
  type TeamMember,
} from "@/entities/player";
import { createRecordedRally } from "./entries";
import type { Team } from "@/entities/team";
import type { User } from "@/entities/user";
import { byScore } from "./results";

type GameTeam = Game["teams"]["home"];
type Match = Game["info"];
type InvitedPlayer = Extract<Player, { status: PlayerStatus.INVITED }>;
type UnlinkedPlayer = Extract<Player, { status: PlayerStatus.NONE }>;

const playerBase = {
  id: "player-1",
  name: "Test Player",
  number: 1,
  position: Position.OH,
  teamId: "team-1",
  createdAt: new Date("2025-01-01"),
  updatedAt: new Date("2025-01-01"),
};

export function createPlayer(overrides?: Partial<TeamMember>): TeamMember {
  return {
    ...playerBase,
    status: PlayerStatus.JOINED,
    userId: "user-1",
    role: PlayerRole.MEMBER,
    ...overrides,
  };
}

export function createUnlinkedPlayer(
  overrides?: Partial<UnlinkedPlayer>,
): UnlinkedPlayer {
  return { ...playerBase, status: PlayerStatus.NONE, ...overrides };
}

type InvitedOverrides = Partial<
  Omit<InvitedPlayer, "status" | "userId" | "email">
> & { userId?: string; email?: string };

export function createInvitedPlayer(
  overrides: InvitedOverrides = {},
): InvitedPlayer {
  const { userId, email, ...rest } = overrides;
  return {
    ...playerBase,
    status: PlayerStatus.INVITED,
    role: PlayerRole.MEMBER,
    ...rest,
    ...(userId ? { userId } : { email: email ?? "invited@example.com" }),
  } as InvitedPlayer;
}

export function createTeam(overrides?: Partial<Team>): Team {
  return {
    id: "team-1",
    name: "Test Team",
    lineups: [],
    createdAt: new Date("2025-01-01"),
    updatedAt: new Date("2025-01-01"),
    ...overrides,
  };
}

export function createUser(overrides?: Partial<User>): User {
  return {
    id: "user-1",
    name: "Test User",
    email: "test@example.com",
    emailVerified: true,
    createdAt: new Date("2025-01-01"),
    updatedAt: new Date("2025-01-01"),
    ...overrides,
  };
}

function createDefaultMatch(): Match {
  return {
    name: "Test Match",
    number: 1,
    phase: MatchPhase.NONE,
    division: MatchDivision.NONE,
    category: MatchCategory.NONE,
    format: { maxSets: 3, targetScore: 25, decidingSetTargetScore: 15 },
  };
}

function createDefaultGameTeam(overrides?: Partial<GameTeam>): GameTeam {
  return {
    id: "game-team-1",
    name: "Game Team",
    players: [],
    staffs: [],
    ...overrides,
  };
}

function createDefaultSet(): Set {
  const lineups = () => ({
    home: {
      options: {
        liberoReplaceMode: 0 as const,
        liberoReplacePosition: Position.NONE as const,
      },
      starting: [],
      liberos: [],
      substitutes: [],
    },
  });
  return {
    result: byScore(true),
    targetScore: 25,
    startingLineups: lineups(),
    lineups: lineups(),
    options: { serve: "home" },
    entries: [
      createRecordedRally({
        home: { score: 1, type: MoveType.ATTACK, num: 1 },
        away: { score: 0, type: MoveType.RECEPTION, num: 1 },
      }),
    ],
  };
}

export function createGame(overrides?: Partial<Game>): Game {
  return {
    id: "game-1",
    result: byScore(true),
    teamId: "team-1",
    info: createDefaultMatch(),
    teams: {
      home: createDefaultGameTeam({ id: "team-1", name: "Home Team" }),
      away: createDefaultGameTeam({ id: "team-2", name: "Away Team" }),
    },
    sets: [createDefaultSet()],
    ...overrides,
  };
}
