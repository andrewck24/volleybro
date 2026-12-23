import { CommonReason, ValidationError } from "@/entities/errors";
import {
  EntryType,
  isMatchEndedEarly,
  type Game,
  type GameSummary,
  type MatchResult,
  type SetResult,
} from "@/entities/game";
import type { Types } from "mongoose";

type RawRef = Types.ObjectId | null | undefined;
type RawLineupPlayer = {
  playerId?: RawRef;
  position?: string;
  sub?: { playerId?: RawRef; entryIndex?: { in?: number; out?: number } };
};
type RawLineup = {
  options?: unknown;
  starting?: RawLineupPlayer[];
  liberos?: RawLineupPlayer[];
  substitutes?: RawLineupPlayer[];
};
type RawSnapshot = { playerId?: RawRef } & Record<string, unknown>;
type RawTeam = {
  players?: RawSnapshot[];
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
  win?: boolean | null;
  startingLineups?: { home?: RawLineup; away?: RawLineup };
  lineups?: { home?: RawLineup; away?: RawLineup };
  entries?: RawEntry[];
  ver?: number;
} & Record<string, unknown>;

function mapLineupPlayerRead(p: RawLineupPlayer) {
  return {
    id: p?.playerId?.toString() ?? null,
    position: p?.position,
    sub: p?.sub
      ? {
          id: p.sub.playerId?.toString() ?? null,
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

function mapTeamRead(team: RawTeam | undefined) {
  if (!team) return team;
  return {
    ...team,
    players: (team.players ?? []).map((p) => mapSnapshotRead(p)),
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

export function mapEntryRead(raw: RawEntry) {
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

type StoredResult<R> = { result?: R | null; win?: boolean | null };

export function readResult<R extends SetResult | MatchResult>({
  result,
  win,
}: StoredResult<R>): R | null {
  if (result !== undefined) return result;
  if (win === undefined || win === null) return null;
  return { winner: win ? "home" : "away", endedBy: "score" } as R;
}

export function mapSetRead(rawSet: RawSet) {
  const { ver: _ver, win, ...set } = rawSet;
  void _ver;
  if (!set.startingLineups?.home)
    throw new ValidationError(
      CommonReason.INVALID_INPUT,
      "A set must have starting lineups",
    );
  return {
    ...set,
    result: readResult<SetResult>({ result: set.result, win }),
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
  win?: boolean | null;
} & Record<string, unknown>;

export function toGame({ win, ...obj }: RawGame): Game {
  return {
    ...obj,
    result: readResult<MatchResult>({ result: obj.result, win }),
    id: obj._id.toString(),
    teamId: obj.teamId.toString(),
    teams: {
      home: mapTeamRead(obj.teams?.home),
      away: mapTeamRead(obj.teams?.away),
    },
    sets: (obj.sets ?? []).map((s) => mapSetRead(s)),
  } as unknown as Game;
}

type RawSummaryTeam = { _id?: Types.ObjectId; name: string };

export type RawSummary = StoredResult<MatchResult> & {
  _id: Types.ObjectId;
  info: GameSummary["info"];
  teams: { home: RawSummaryTeam; away: RawSummaryTeam };
  sets?: (StoredResult<SetResult> & {
    targetScore?: number;
    lastRally?: { home: { score: number }; away: { score: number } };
  })[];
};

export function toGameSummary({
  _id,
  info,
  teams,
  sets = [],
  ...stored
}: RawSummary): GameSummary {
  const result = readResult<MatchResult>(stored);
  const scored = sets.map((set) => ({
    lastScore: set.lastRally
      ? {
          home: set.lastRally.home.score,
          away: set.lastRally.away.score,
        }
      : null,
    targetScore: set.targetScore,
    result: readResult(set),
  }));
  const winners = scored.map((set) => set.result?.winner);
  const summarize = (side: "home" | "away") => ({
    id: String(teams[side]?._id),
    name: teams[side]?.name,
    sets: winners.filter((winner) => winner === side).length,
    scores: sets.map((set) => set.lastRally?.[side].score ?? null) as number[],
  });

  return {
    id: _id.toString(),
    result,
    isEarly: isMatchEndedEarly({
      setCount: info?.scoring?.setCount,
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

function mapLineupPlayerWrite(p: {
  id?: string | null;
  position?: string;
  sub?: { id?: string; entryIndex?: { in?: number; out?: number } };
}) {
  return {
    playerId: normalizePlayerReference(p?.id),
    position: p?.position,
    sub: p?.sub
      ? {
          playerId: normalizePlayerReference(p.sub.id),
          entryIndex: p.sub.entryIndex,
        }
      : undefined,
  };
}

export function toLineupWrite<
  T extends {
    starting?: unknown[];
    liberos?: unknown[];
    substitutes?: unknown[];
  },
>(lineup: T | undefined) {
  if (!lineup) return lineup;
  const map = (arr: unknown[] | undefined) =>
    (arr ?? []).map((p) =>
      mapLineupPlayerWrite(p as Parameters<typeof mapLineupPlayerWrite>[0]),
    );
  return {
    ...lineup,
    starting: map(lineup.starting),
    liberos: map(lineup.liberos),
    substitutes: map(lineup.substitutes),
  };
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
        lineup?: {
          starting?: unknown[];
          liberos?: unknown[];
          substitutes?: unknown[];
        };
      })
    | undefined,
) {
  if (!team) return team;
  return {
    ...team,
    players: (team.players ?? []).map((p) =>
      mapSnapshotWrite(p as { id?: string | null } & Record<string, unknown>),
    ),
    staffs: (team.staffs ?? []).map((s) =>
      mapSnapshotWrite(s as { id?: string | null } & Record<string, unknown>),
    ),
    lineup: team.lineup ? toLineupWrite(team.lineup) : team.lineup,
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
      { in?: string | null; out?: string | null } | undefined;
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

type RawLineupsWrite = {
  home?: { starting?: unknown[] };
  away?: { starting?: unknown[] };
};

function mapLineupsWrite(lineups: RawLineupsWrite | undefined) {
  if (!lineups) return lineups;
  return {
    home: toLineupWrite(lineups.home as Parameters<typeof toLineupWrite>[0]),
    away: lineups.away
      ? toLineupWrite(lineups.away as Parameters<typeof toLineupWrite>[0])
      : lineups.away,
  };
}

function mapSetWrite(
  set: Record<string, unknown> & {
    startingLineups?: RawLineupsWrite;
    lineups?: RawLineupsWrite;
    entries?: unknown[];
  },
) {
  return {
    ...set,
    startingLineups: mapLineupsWrite(set.startingLineups),
    lineups: mapLineupsWrite(set.lineups),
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
