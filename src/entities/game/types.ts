import type { Lineup, LineupPlayer } from "@/entities/team";

export enum MatchPhase {
  NONE,
  ELIM,
  SEED,
  QUAL,
  FINAL,
}
export enum MatchDivision {
  NONE,
  MEN,
  WOMEN,
  MIXED,
}
export enum MatchCategory {
  NONE,
  SENIOR,
  JUNIOR,
  YOUTH,
}

export type PlayingFormat = {
  maxSets: number | null;
  targetScore?: number;
  decidingSetTargetScore: number;
};

type MatchInfo = {
  id?: string;
  name?: string;
  number?: number;
  phase?: MatchPhase;
  division?: MatchDivision;
  category?: MatchCategory;
  format: PlayingFormat;
  location?: {
    city?: string;
    hall?: string;
  };
  time?: {
    date?: Date;
    start?: string;
    end?: string;
  };
};

export enum MoveType {
  SERVING = 1,
  BLOCKING,
  ATTACK,
  RECEPTION,
  DEFENSE,
  SETTING,
  UNFORCED,
}
export type GamePlayer = {
  id: string;
  playerId?: string;
  number: number;
  name?: string;
};
type Staff = {
  id: string;
  name: string;
  number: number;
  position: "" | "C" | "AC" | "T" | "M";
};

export type GameTeam = {
  id?: string;
  name: string;
  nickname?: string;
  players?: GamePlayer[];
  staffs?: Staff[];
  lineup?: SetLineup;
};

type RallyDetail = {
  score: number;
  type: MoveType;
  num: number;
  player?: {
    id: string | null;
    zone: number;
  };
};

type Rally = {
  win: boolean;
  home: RallyDetail;
  away: RallyDetail;
};

export type TeamSide = "home" | "away";

type Substitution = {
  team: TeamSide;
  players: {
    in: string;
    out: string;
  };
};

type Timeout = {
  team: TeamSide;
};

type Challenge = {
  team: TeamSide;
  challengeType: string;
  success: boolean;
};

export enum EntryType {
  RALLY = "Rally",
  SUBSTITUTION = "Substitution",
  TIMEOUT = "Timeout",
  CHALLENGE = "Challenge",
}

export type EntryIdentity = {
  id: string;
  seq: number;
};

type RallyEntry = { type: EntryType.RALLY } & EntryIdentity & Rally;
type SubstitutionEntry = {
  type: EntryType.SUBSTITUTION;
} & EntryIdentity &
  Substitution;
type TimeoutEntry = { type: EntryType.TIMEOUT } & EntryIdentity & Timeout;
type ChallengeEntry = { type: EntryType.CHALLENGE } & EntryIdentity & Challenge;

export type EntryContent =
  | RallyEntry
  | SubstitutionEntry
  | TimeoutEntry
  | ChallengeEntry;

export type EntryRecord = {
  recordedBy: string;
  recordedAt: Date;
  editedBy?: string;
  editedAt?: Date;
};

export type Entry = EntryContent & EntryRecord;

export type EntryWrite = { entry: EntryContent; at: Date };

export type SetLineupPlayer = {
  gamePlayerId: string | null;
  position?: LineupPlayer["position"];
};

type LineupOf<P> = {
  options: Lineup["options"];
  starting: P[];
  liberos: P[];
  substitutes: P[];
};

export type SetLineup = LineupOf<SetLineupPlayer>;

export type SetLineups = {
  home: SetLineup;
  away?: SetLineup;
};

export type CurrentLineupPlayer = SetLineupPlayer & {
  sub?: {
    gamePlayerId: string | null;
    entryIndex: { in?: number; out?: number };
  };
};

export type CurrentLineup = LineupOf<CurrentLineupPlayer>;

export type CurrentLineups = {
  home: CurrentLineup;
  away?: CurrentLineup;
};

export type MatchWinner = TeamSide | "draw";

export type SetResult = {
  winner: TeamSide;
  endedBy: "score" | "set" | "match";
  replaced?: TeamSide;
};

export type MatchResult = {
  winner: MatchWinner;
  endedBy: "score" | "manual";
};

export type Set = {
  result: SetResult | null;
  targetScore?: number;
  startingLineups: SetLineups;
  lineups: CurrentLineups;
  options: {
    serve: TeamSide;
    time?: {
      start: string;
      end: string;
    };
  };
  entries: Entry[];
};

export type Game = {
  id: string;
  result: MatchResult | null;
  teamId: string;
  info: MatchInfo;
  teams: {
    home: GameTeam;
    away: GameTeam;
  };
  sets: Set[];
};

export type MatchInfoChange = Partial<{
  homeName: string;
  homeNickname: string;
  awayName: string;
  awayNickname: string;
  name: string;
  date: string | null;
  number: number | null;
  phase: MatchPhase | null;
  division: MatchDivision | null;
  category: MatchCategory | null;
  start: string;
  city: string;
  hall: string;
}>;

type GameSummaryTeam = Pick<GameTeam, "name" | "nickname"> & {
  id: string;
  sets: number;
  scores: (number | null)[];
};

export type GameSummary = {
  id: string;
  result: MatchResult | null;
  isEarly: boolean;
  info: MatchInfo;
  teams: {
    home: GameSummaryTeam;
    away: GameSummaryTeam;
  };
};

type DerivableDetail = {
  score: number;
  type: MoveType;
  player?: { id?: string | null } | null;
};

export type DerivableRally = {
  win: boolean;
  home: DerivableDetail;
  away: DerivableDetail;
};

export type DerivableEntry = {
  type: EntryType;
  win?: boolean;
  home?: DerivableDetail;
  away?: DerivableDetail;
  team?: TeamSide;
};
