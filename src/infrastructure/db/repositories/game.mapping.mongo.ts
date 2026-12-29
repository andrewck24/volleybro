import { CommonReason, ValidationError } from "@/entities/errors";
import {
  EntryType,
  isMatchEndedEarly,
  type Game,
  type GameSummary,
  type MatchResult,
  type SetResult,
  type TeamSide,
} from "@/entities/game";
import type { Types } from "mongoose";

type RawRef = Types.ObjectId | null | undefined;
type RawLineupPlayer = {
  gamePlayerId?: RawRef;
  position?: string;
  sub?: { gamePlayerId?: RawRef; entryIndex?: { in?: number; out?: number } };
};
type RawLineup = {
  options?: unknown;
  starting?: RawLineupPlayer[];
  liberos?: RawLineupPlayer[];
  substitutes?: RawLineupPlayer[];
};
type RawSnapshot = { playerId?: RawRef } & Record<string, unknown>;
type RawPlayer = { id: Types.ObjectId; playerId?: RawRef } & Record<
  string,
  unknown
>;
type RawTeam = {
  players?: RawPlayer[];
  staffs?: RawSnapshot[];
  lineup?: RawLineup;
} & Record<string, unknown>;
type RawRallyDetail = {
  player?: { playerId?: RawRef; zone?: number };
} & Record<string, unknown>;
type RawEntry = {
  type?: EntryType;
  recordedBy?: RawRef;
  recordedAt?: Date;
  editedBy?: RawRef;
  home?: RawRallyDetail;
  away?: RawRallyDetail;
  players?: { in?: RawRef; out?: RawRef };
} & Record<string, unknown>;
export type RawSet = {
  result?: SetResult | null;
  startingLineups?: { home?: RawLineup; away?: RawLineup };
  lineups?: { home?: RawLineup; away?: RawLineup };
  entries?: RawEntry[];
  ver?: number;
} & Record<string, unknown>;

function mapLineupPlayerRead(p: RawLineupPlayer) {
  return {
    gamePlayerId: p?.gamePlayerId?.toString() ?? null,
    position: p?.position,
    sub: p?.sub
      ? {
          gamePlayerId: p.sub.gamePlayerId?.toString() ?? null,
          entryIndex: p.sub.entryIndex ?? {},
        }
      : undefined,
  };
}

function toLineupRead(lineup: RawLineup | undefined) {
  if (!lineup) return lineup;
  return {
    options: lineup.options,
    starting: (lineup.starting ?? []).map((p) => mapLineupPlayerRead(p)),
    liberos: (lineup.liberos ?? []).map((p) => mapLineupPlayerRead(p)),
    substitutes: (lineup.substitutes ?? []).map((p) => mapLineupPlayerRead(p)),
  };
}

function mapSnapshotRead(snapshot: RawSnapshot) {
  const { playerId, ...rest } = snapshot;
  return { ...rest, id: playerId?.toString() ?? null };
}

const mapPlayerRead = ({ id, playerId, ...rest }: RawPlayer) => ({
  ...rest,
  id: id.toString(),
  ...(playerId && { playerId: playerId.toString() }),
});

function mapTeamRead(team: RawTeam | undefined) {
  if (!team) return team;
  return {
    ...team,
    players: (team.players ?? []).map(mapPlayerRead),
    staffs: (team.staffs ?? []).map((s) => mapSnapshotRead(s)),
    lineup: team.lineup ? toLineupRead(team.lineup) : team.lineup,
  };
}

function mapRallyDetailRead(detail: RawRallyDetail | undefined) {
  if (!detail?.player) return detail;
  return {
    ...detail,
    player: {
      id: detail.player.playerId?.toString() ?? null,
      zone: detail.player.zone,
    },
  };
}

function mapRecorderRead(entry: RawEntry) {
  if (!entry?.recordedBy || !entry.recordedAt)
    throw new ValidationError(
      CommonReason.INVALID_INPUT,
      "An entry must have a recordedBy and a recordedAt",
    );
  return {
    ...entry,
    recordedBy: entry.recordedBy.toString(),
    editedBy: entry.editedBy?.toString(),
  };
}

function mapEntryRead(raw: RawEntry) {
  const entry = mapRecorderRead(raw);
  if (entry?.type === EntryType.RALLY) {
    return {
      ...entry,
      home: mapRallyDetailRead(entry.home),
      away: mapRallyDetailRead(entry.away),
    };
  }
  if (entry?.type === EntryType.SUBSTITUTION && entry.players) {
    return {
      ...entry,
      players: {
        in: entry.players.in?.toString() ?? entry.players.in,
        out: entry.players.out?.toString() ?? entry.players.out,
      },
    };
  }
  return entry;
}

export function mapSetRead(rawSet: RawSet) {
  const { ver: _ver, ...set } = rawSet;
  void _ver;
  if (!set.startingLineups?.home)
    throw new ValidationError(
      CommonReason.INVALID_INPUT,
      "A set must have starting lineups",
    );
  return {
    ...set,
    result: set.result ?? null,
    startingLineups: {
      home: toLineupRead(set.startingLineups.home),
      away: set.startingLineups.away
        ? toLineupRead(set.startingLineups.away)
        : set.startingLineups.away,
    },
    lineups: {
      home: toLineupRead(set.lineups?.home),
      away: set.lineups?.away
        ? toLineupRead(set.lineups.away)
        : set.lineups?.away,
    },
    entries: (set.entries ?? []).map((e) => mapEntryRead(e)),
  };
}

export type RawGame = {
  _id: Types.ObjectId;
  teamId: Types.ObjectId;
  teams?: { home?: RawTeam; away?: RawTeam };
  sets?: RawSet[];
  result?: MatchResult | null;
} & Record<string, unknown>;

export function toGame(obj: RawGame): Game {
  return {
    ...obj,
    result: obj.result ?? null,
    id: obj._id.toString(),
    teamId: obj.teamId.toString(),
    teams: {
      home: mapTeamRead(obj.teams?.home),
      away: mapTeamRead(obj.teams?.away),
    },
    sets: (obj.sets ?? []).map((s) => mapSetRead(s)),
  } as unknown as Game;
}

type RawSummaryTeam = { _id?: Types.ObjectId; name: string; nickname?: string };

export type RawSummary = {
  result?: MatchResult | null;
  _id: Types.ObjectId;
  info: GameSummary["info"];
  teams: { home: RawSummaryTeam; away: RawSummaryTeam };
  sets?: {
    result?: SetResult | null;
    targetScore?: number;
    lastRally?: { home: { score: number }; away: { score: number } };
  }[];
};

export function toGameSummary({
  _id,
  info,
  teams,
  sets = [],
  result: storedResult,
}: RawSummary): GameSummary {
  const result = storedResult ?? null;
  const scored = sets.map((set) => ({
    lastScore: set.lastRally
      ? {
          home: set.lastRally.home.score,
          away: set.lastRally.away.score,
        }
      : null,
    targetScore: set.targetScore,
    result: set.result ?? null,
  }));
  const winners = scored.map((set) => set.result?.winner);
  const summarize = (side: TeamSide) => ({
    id: String(teams[side]?._id),
    name: teams[side]?.name,
    nickname: teams[side]?.nickname,
    sets: winners.filter((winner) => winner === side).length,
    scores: sets.map((set) => set.lastRally?.[side].score ?? null),
  });

  return {
    id: _id.toString(),
    result,
    isEarly: isMatchEndedEarly({
      maxSets: info.format.maxSets,
      result,
      sets: scored,
    }),
    info,
    teams: { home: summarize("home"), away: summarize("away") },
  };
}

function normalizePlayerReference(id: string | null | undefined) {
  return id || null;
}

function mapSnapshotWrite(
  snapshot: { id?: string | null } & Record<string, unknown>,
) {
  const { id, ...rest } = snapshot;
  return { ...rest, playerId: normalizePlayerReference(id) };
}

function mapTeamWrite(
  team:
    | (Record<string, unknown> & {
        players?: unknown[];
        staffs?: unknown[];
      })
    | undefined,
) {
  if (!team) return team;
  return {
    ...team,
    players: team.players ?? [],
    staffs: (team.staffs ?? []).map((s) =>
      mapSnapshotWrite(s as { id?: string | null } & Record<string, unknown>),
    ),
  };
}

function mapRallyDetailWrite(detail: unknown) {
  const d = detail as
    | ({ player?: { id?: string | null; zone?: number } } & Record<
        string,
        unknown
      >)
    | undefined;
  if (!d?.player) return d;
  return {
    ...d,
    player: {
      playerId: normalizePlayerReference(d.player.id),
      zone: d.player.zone,
    },
  };
}

export function mapEntryWrite(
  entry: Record<string, unknown> & { type?: EntryType },
) {
  if (entry?.type === EntryType.RALLY) {
    return {
      ...entry,
      home: mapRallyDetailWrite(entry.home),
      away: mapRallyDetailWrite(entry.away),
    };
  }
  if (entry?.type === EntryType.SUBSTITUTION) {
    const players = entry.players as
      | { in?: string | null; out?: string | null }
      | undefined;
    if (!players) return entry;
    return {
      ...entry,
      players: {
        in: normalizePlayerReference(players.in),
        out: normalizePlayerReference(players.out),
      },
    };
  }
  return entry;
}

function mapSetWrite(
  set: Record<string, unknown> & {
    entries?: unknown[];
  },
) {
  return {
    ...set,
    entries: (set.entries ?? []).map((e) =>
      mapEntryWrite(e as Record<string, unknown> & { type?: EntryType }),
    ),
  };
}

export function toGameDoc(data: Partial<Game>) {
  const { id: _id, ...rest } = data;
  void _id;
  const doc: Record<string, unknown> = { ...rest };
  if (data.teams) {
    doc.teams = {
      home: mapTeamWrite(
        data.teams.home as unknown as Parameters<typeof mapTeamWrite>[0],
      ),
      away: mapTeamWrite(
        data.teams.away as unknown as Parameters<typeof mapTeamWrite>[0],
      ),
    };
  }
  if (data.sets) {
    doc.sets = data.sets.map((s) =>
      mapSetWrite(s as unknown as Parameters<typeof mapSetWrite>[0]),
    );
  }
  return doc;
}
