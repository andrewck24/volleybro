import { ValidationError, CommonReason, GameReason } from "@/entities/errors";
import { Lineup, LineupPlayer } from "@/entities/team";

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

export type MatchScoring = {
  setCount: number;
  targetScore?: number;
  decidingSetPoints: number;
};

export type Match = {
  id?: string;
  name?: string;
  number?: number;
  phase?: MatchPhase;
  division?: MatchDivision;
  category?: MatchCategory;
  scoring: MatchScoring;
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

type PlayerStatsMoveType = Exclude<MoveType, MoveType.UNFORCED>;

export type PlayerStats = {
  [key in PlayerStatsMoveType]: {
    success: number;
    error: number;
  };
};

export class PlayerStatsClass implements PlayerStats {
  [MoveType.SERVING]: { success: number; error: number };
  [MoveType.BLOCKING]: { success: number; error: number };
  [MoveType.ATTACK]: { success: number; error: number };
  [MoveType.RECEPTION]: { success: number; error: number };
  [MoveType.DEFENSE]: { success: number; error: number };
  [MoveType.SETTING]: { success: number; error: number };

  constructor() {
    this[MoveType.SERVING] = { success: 0, error: 0 };
    this[MoveType.BLOCKING] = { success: 0, error: 0 };
    this[MoveType.ATTACK] = { success: 0, error: 0 };
    this[MoveType.RECEPTION] = { success: 0, error: 0 };
    this[MoveType.DEFENSE] = { success: 0, error: 0 };
    this[MoveType.SETTING] = { success: 0, error: 0 };
  }
}

export type Player = {
  id: string;
  name: string;
  number: number;
};

export function validateLineupPlayers(
  lineup: Lineup,
  roster: readonly Pick<Player, "id">[],
): void {
  const rosterIds = new Set(
    roster
      .filter((player) => player.id != null)
      .map((player) => String(player.id)),
  );

  const referencedIds = [
    ...lineup.starting,
    ...lineup.liberos,
    ...lineup.substitutes,
  ].flatMap((entry) => [entry.id, entry.sub?.id ?? null]);

  for (const id of referencedIds) {
    if (id != null && !rosterIds.has(String(id))) {
      throw new ValidationError(
        GameReason.STALE_LINEUP,
        "Lineup references a player not on the team roster",
      );
    }
  }
}

export type TeamStats = PlayerStats & {
  [MoveType.UNFORCED]: { success: number; error: number };
  rotation: number;
  timeout: number;
  substitution: number;
  challenge: number;
};

export class TeamStatsClass implements TeamStats {
  [MoveType.SERVING]: { success: number; error: number };
  [MoveType.BLOCKING]: { success: number; error: number };
  [MoveType.ATTACK]: { success: number; error: number };
  [MoveType.RECEPTION]: { success: number; error: number };
  [MoveType.DEFENSE]: { success: number; error: number };
  [MoveType.SETTING]: { success: number; error: number };
  [MoveType.UNFORCED]: { success: number; error: number };
  rotation: number;
  timeout: number;
  substitution: number;
  challenge: number;

  constructor() {
    this[MoveType.SERVING] = { success: 0, error: 0 };
    this[MoveType.BLOCKING] = { success: 0, error: 0 };
    this[MoveType.ATTACK] = { success: 0, error: 0 };
    this[MoveType.RECEPTION] = { success: 0, error: 0 };
    this[MoveType.DEFENSE] = { success: 0, error: 0 };
    this[MoveType.SETTING] = { success: 0, error: 0 };
    this[MoveType.UNFORCED] = { success: 0, error: 0 };
    this.rotation = 0;
    this.timeout = 2;
    this.substitution = 6;
    this.challenge = 2;
  }
}

export type Staff = {
  id: string;
  name: string;
  number: number;
  position: "" | "C" | "AC" | "T" | "M";
};

export type Team = {
  id?: string;
  name: string;
  players?: Player[];
  staffs?: Staff[];
  lineup?: Lineup;
};

export type RallyDetail = {
  score: number;
  type: MoveType;
  num: number;
  player?: {
    id: string | null;
    zone: number;
  };
};

export type Rally = {
  win: boolean;
  home: RallyDetail;
  away: RallyDetail;
};

export enum Side {
  HOME = 1,
  AWAY = 0,
}

export type Substitution = {
  team: Side;
  players: {
    in: string;
    out: string;
  };
};

export type Timeout = {
  team: Side;
};

export type Challenge = {
  team: Side;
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

export type RallyEntry = { type: EntryType.RALLY } & EntryIdentity & Rally;
export type SubstitutionEntry = {
  type: EntryType.SUBSTITUTION;
} & EntryIdentity &
  Substitution;
export type TimeoutEntry = { type: EntryType.TIMEOUT } & EntryIdentity &
  Timeout;
export type ChallengeEntry = { type: EntryType.CHALLENGE } & EntryIdentity &
  Challenge;

export type EntryContent =
  RallyEntry | SubstitutionEntry | TimeoutEntry | ChallengeEntry;

export type EntryRecord = {
  recordedBy: string;
  recordedAt: Date;
  editedBy?: string;
  editedAt?: Date;
};

export type Entry = EntryContent & EntryRecord;

export type EntryWrite = { entry: EntryContent; at: Date };

export const createRallyEntry = (rally: Rally & EntryIdentity): RallyEntry => ({
  type: EntryType.RALLY,
  ...rally,
});
export const createSubstitutionEntry = (
  sub: Substitution & EntryIdentity,
): SubstitutionEntry => ({
  type: EntryType.SUBSTITUTION,
  ...sub,
});
export const createTimeoutEntry = (
  timeout: Timeout & EntryIdentity,
): TimeoutEntry => ({
  type: EntryType.TIMEOUT,
  ...timeout,
});
export const createChallengeEntry = (
  challenge: Challenge & EntryIdentity,
): ChallengeEntry => ({
  type: EntryType.CHALLENGE,
  ...challenge,
});

export type SetLineups = {
  home: Lineup;
  away?: Lineup;
};

export type Set = {
  win: boolean | null;
  targetScore?: number;
  startingLineups: SetLineups;
  lineups: SetLineups;
  options: {
    serve: "home" | "away";
    time?: {
      start: string;
      end: string;
    };
  };
  entries: Entry[];
};

export type Game = {
  id: string;
  win: boolean | null;
  teamId: string;
  info: Match;
  teams: {
    home: Team;
    away: Team;
  };
  sets: Set[];
};

export type GameSummary = {
  id: string;
  win: boolean | null;
  info: Match;
  teams: {
    home: { id: string; name: string; sets: number; scores: number[] };
    away: { id: string; name: string; sets: number; scores: number[] };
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
  team?: Side;
};

export const SET_ALLOWANCES = {
  substitution: 6,
  timeout: 2,
  challenge: 2,
} as const;

const isRally = (
  entry: DerivableEntry | undefined,
): entry is DerivableEntry & DerivableRally =>
  entry?.type === EntryType.RALLY &&
  entry.home !== undefined &&
  entry.away !== undefined &&
  entry.win !== undefined;

export function getPreviousRally(
  entries: readonly DerivableEntry[] | undefined,
  entryIndex: number,
): DerivableRally | null {
  if (!entries || entryIndex <= 0) return null;

  for (let i = entryIndex - 1; i >= 0; i--) {
    const entry = entries[i];
    if (isRally(entry))
      return { win: entry.win, home: entry.home, away: entry.away };
  }

  return null;
}

export function deriveServingStatus(
  set:
    | {
        options: { serve: "home" | "away" };
        entries?: readonly DerivableEntry[];
      }
    | undefined,
  entryIndex: number,
): boolean {
  const previousRally = getPreviousRally(set?.entries, entryIndex);
  if (previousRally) return previousRally.win;
  return set ? set.options.serve === "home" : true;
}

export const MIN_TARGET_SCORE = 1;
export const MAX_TARGET_SCORE = 99;

export const NEW_MATCH_SCORING = {
  setCount: 3,
  targetScore: 25,
  decidingSetPoints: 15,
} as const satisfies MatchScoring;

export type RequestedScoring = Required<MatchScoring>;

export const newSetTargetScore = (
  scoring: MatchScoring,
  setIndex: number,
): number =>
  scoring.setCount > 1 && setIndex === scoring.setCount - 1
    ? scoring.decidingSetPoints
    : (scoring.targetScore ?? NEW_MATCH_SCORING.targetScore);

type JudgedSet = {
  win?: boolean | null;
  targetScore?: number;
  entries?: readonly DerivableEntry[];
};

export type SetPhase = { isSetInProgress: boolean; isSetPoint: boolean };

export function deriveSetPhase(
  set: JudgedSet | undefined,
  entryIndex: number,
): SetPhase {
  if (!set) return { isSetInProgress: false, isSetPoint: false };

  const { targetScore } = set;
  if (targetScore === undefined)
    return {
      isSetInProgress:
        (set.win ?? null) === null || entryIndex < (set.entries?.length ?? 0),
      isSetPoint: false,
    };

  const rally = getPreviousRally(set.entries, entryIndex);
  if (!rally) return { isSetInProgress: true, isSetPoint: false };

  const { home, away } = rally;
  if (home.score < targetScore - 1 && away.score < targetScore - 1)
    return { isSetInProgress: true, isSetPoint: false };

  if (
    (home.score === targetScore - 1 && home.score > away.score) ||
    (away.score === targetScore - 1 && away.score > home.score)
  )
    return { isSetInProgress: true, isSetPoint: true };

  if (
    home.score >= targetScore - 1 &&
    away.score >= targetScore - 1 &&
    (home.score - away.score === 1 || away.score - home.score === 1)
  )
    return { isSetInProgress: true, isSetPoint: true };

  if (home.score >= targetScore && home.score - away.score >= 2)
    return { isSetInProgress: false, isSetPoint: false };
  if (away.score >= targetScore && away.score - home.score >= 2)
    return { isSetInProgress: false, isSetPoint: false };

  return { isSetInProgress: true, isSetPoint: false };
}

export function isSeqChanged(
  existing: EntryIdentity,
  incoming: EntryIdentity,
): boolean {
  return existing.seq !== incoming.seq;
}

function assertSeqFixed(existing: EntryIdentity, incoming: EntryIdentity) {
  if (isSeqChanged(existing, incoming))
    throw new ValidationError(
      GameReason.ENTRY_SEQ_CHANGED,
      "An entry's seq is fixed once it is created",
    );
}

type EntryKind = { type: EntryType; win?: boolean | null };

function assertKindFixed(existing: EntryKind, incoming: EntryKind) {
  if (existing.type !== incoming.type)
    throw new ValidationError(
      GameReason.ENTRY_TYPE_CHANGED,
      "An entry's type is fixed once it is created",
    );
  if (existing.type === EntryType.RALLY && existing.win !== incoming.win)
    throw new ValidationError(
      GameReason.ENTRY_WINNER_CHANGED,
      "The side that won a rally is fixed once it is recorded",
    );
}

function mergeEntries<T extends EntryIdentity>(
  entries: readonly T[],
  incoming: readonly T[],
): T[] {
  const next = entries.slice();

  for (const entry of incoming) {
    const at = next.findIndex((e) => e.id === entry.id);
    const existing = next[at];
    if (!existing) next.push(entry);
    else {
      assertSeqFixed(existing, entry);
      next[at] = entry;
    }
  }

  return next.sort((a, b) => a.seq - b.seq);
}

export type LineupEntry = {
  type: EntryType;
  seq: number;
  team?: Side;
  players?: { in: string; out: string };
};

type LineupRecomputation<T extends LineupEntry> = {
  lineups: SetLineups;
  firstInvalid?: T;
};

function applySubstitution(
  lineup: Lineup | undefined,
  players: { in: string; out: string },
  seq: number,
): Lineup | null {
  const starterAt = lineup?.starting.findIndex((p) => p.id === players.out);
  const benchAt = lineup?.substitutes.findIndex((p) => p.id === players.in);
  if (!lineup || starterAt === undefined || benchAt === undefined) return null;
  const starter = lineup.starting[starterAt];
  const bench = lineup.substitutes[benchAt];
  if (!starter || !bench) return null;

  const swapped = (
    player: LineupPlayer,
    id: string,
    other: string,
  ): LineupPlayer => ({
    ...player,
    id,
    sub: {
      id: other,
      entryIndex:
        player.sub?.entryIndex.in !== undefined
          ? { ...player.sub.entryIndex, out: seq }
          : { in: seq },
    },
  });

  return {
    ...lineup,
    starting: lineup.starting.map((p, i) =>
      i === starterAt ? swapped(p, players.in, players.out) : p,
    ),
    substitutes: lineup.substitutes.map((p, i) =>
      i === benchAt ? swapped(p, players.out, players.in) : p,
    ),
  };
}

function recomputeLineups<T extends LineupEntry>(
  startingLineups: SetLineups,
  entries: readonly T[],
): LineupRecomputation<T> {
  let lineups = startingLineups;

  for (const entry of [...entries].sort((a, b) => a.seq - b.seq)) {
    if (entry.type !== EntryType.SUBSTITUTION || !entry.players) continue;

    const side = entry.team === Side.AWAY ? "away" : "home";
    const next = applySubstitution(lineups[side], entry.players, entry.seq);
    if (!next) return { lineups, firstInvalid: entry };
    lineups = { ...lineups, [side]: next };
  }

  return { lineups };
}

type WritableEntry = EntryIdentity & LineupEntry & DerivableEntry;

type WritableSet = {
  startingLineups: SetLineups;
  entries: readonly WritableEntry[];
};

export type InvalidEntryWrite = {
  substitutionId: string;
  scoreBefore: { home: number; away: number };
};

export function upsertEntries<S extends WritableSet>(
  set: S,
  entries: readonly S["entries"][number][],
):
  | { set: S & { entries: S["entries"][number][]; lineups: SetLineups } }
  | {
      invalid: InvalidEntryWrite;
      set: S & { entries: S["entries"][number][] };
    } {
  const merged = mergeEntries(set.entries, entries);
  const { lineups, firstInvalid } = recomputeLineups(
    set.startingLineups,
    merged,
  );
  if (firstInvalid) {
    const previous = getPreviousRally(merged, merged.indexOf(firstInvalid));
    const scoreBefore = previous
      ? { home: previous.home.score, away: previous.away.score }
      : { home: 0, away: 0 };
    return {
      invalid: { substitutionId: firstInvalid.id, scoreBefore },
      set: { ...set, entries: merged },
    };
  }
  return { set: { ...set, entries: merged, lineups } };
}

export type EntryUpsertStep =
  { id: string; created: Entry } | { id: string; edited: Entry };

export function planEntryUpserts<
  S extends { startingLineups: SetLineups; entries: readonly Entry[] },
>(
  set: S,
  writes: readonly EntryWrite[],
  operator: string,
):
  | {
      set: S & { entries: Entry[]; lineups: SetLineups };
      steps: EntryUpsertStep[];
    }
  | {
      invalid: InvalidEntryWrite;
      set: S & { entries: Entry[] };
    } {
  if (
    writes.some(
      ({ entry }) =>
        typeof entry.id !== "string" || typeof entry.seq !== "number",
    )
  )
    throw new ValidationError(
      CommonReason.INVALID_INPUT,
      "An entry must carry an id and a seq to be written",
    );

  const stored = new Map<string, Entry>(set.entries.map((e) => [e.id, e]));
  const steps = writes.flatMap(({ entry, at }): EntryUpsertStep[] => {
    const existing = stored.get(entry.id);
    if (!existing) {
      const created: Entry = { ...entry, recordedBy: operator, recordedAt: at };
      stored.set(entry.id, created);
      return [{ id: entry.id, created }];
    }

    assertSeqFixed(existing, entry);
    assertKindFixed(existing, entry);

    if (
      existing.recordedBy === operator &&
      existing.recordedAt?.getTime() === at.getTime()
    )
      return [];

    const edited = {
      ...existing,
      ...entry,
      recordedBy: existing.recordedBy,
      recordedAt: existing.recordedAt,
      editedBy: operator,
      editedAt: at,
    } as Entry;
    stored.set(entry.id, edited);
    return [{ id: entry.id, edited }];
  });

  const written = steps.map((s) => ("created" in s ? s.created : s.edited));
  const result = upsertEntries(set, written);
  return "invalid" in result ? result : { set: result.set, steps };
}

function deriveSetResult(set: JudgedSet): boolean | null {
  if (set.targetScore === undefined) return set.win ?? null;

  const entryCount = set.entries?.length ?? 0;
  if (deriveSetPhase(set, entryCount).isSetInProgress) return null;

  const { home, away } = getPreviousRally(set.entries, entryCount)!;
  return home.score > away.score;
}

export const isSetFinished = (set: JudgedSet): boolean =>
  deriveSetResult(set) !== null;

const tallySets = (results: readonly (boolean | null)[]) => ({
  home: results.filter((win) => win === true).length,
  away: results.filter((win) => win === false).length,
});

export const deriveSetsWon = (sets: readonly JudgedSet[]) =>
  tallySets(sets.map(deriveSetResult));

export type GameResults = { sets: (boolean | null)[]; win: boolean | null };

type JudgedGame = {
  win?: boolean | null;
  info: { scoring: { setCount: number } };
  sets: readonly JudgedSet[];
};

export const setsToWin = (setCount: number): number =>
  Math.floor(setCount / 2) + 1;

export function deriveGameResults(game: JudgedGame): GameResults {
  const sets = game.sets.map(deriveSetResult);
  const { home, away } = tallySets(sets);
  const isDecided =
    Math.max(home, away) >= setsToWin(game.info.scoring.setCount);

  return { sets, win: isDecided ? home > away : null };
}

const NEW_SET_REFUSALS = {
  [GameReason.MATCH_DECIDED]: "A set cannot be added to a decided match",
  [GameReason.SET_COUNT_REACHED]: "The match format has no further set",
} as const;

export function newSetRefusal(
  game: JudgedGame,
): keyof typeof NEW_SET_REFUSALS | null {
  if (deriveGameResults(game).win !== null) return GameReason.MATCH_DECIDED;
  return game.sets.length >= game.info.scoring.setCount
    ? GameReason.SET_COUNT_REACHED
    : null;
}

export function assertSetCanBeAdded(game: JudgedGame, setIndex: number) {
  if (game.sets.length !== setIndex)
    throw new ValidationError(
      CommonReason.INVALID_INPUT,
      "A set can only be added after the game's last set",
    );
  const refusal = newSetRefusal(game);
  if (refusal) throw new ValidationError(refusal, NEW_SET_REFUSALS[refusal]);
}

export const isSetCountBelowStarted = (
  setCount: number,
  startedSets: number,
): boolean => setCount < startedSets;

export function assertSetCountAllowed(setCount: number, startedSets: number) {
  if (isSetCountBelowStarted(setCount, startedSets))
    throw new ValidationError(
      GameReason.SET_COUNT_BELOW_STARTED,
      "More sets have started than the format allows",
    );
}

export function deriveUnsavedResults(
  game: JudgedGame,
  writtenSetIndex: number,
): { results: GameResults; sets: number[] } | null {
  if (game.sets[writtenSetIndex]?.targetScore === undefined) return null;

  const results = deriveGameResults(game);
  const sets = game.sets.flatMap(({ win }, setIndex) =>
    results.sets[setIndex] === (win ?? null) ? [] : [setIndex],
  );
  const isMatchSaved = results.win === (game.win ?? null);

  return sets.length === 0 && isMatchSaved ? null : { results, sets };
}

export type DerivedSetStats = {
  home: TeamStats;
  away: TeamStats;
  players: Record<string, PlayerStats>;
};

export function deriveSetStats(
  entries: readonly DerivableEntry[] | undefined,
  set: { options: { serve: "home" | "away" } },
): DerivedSetStats {
  const home = new TeamStatsClass();
  const away = new TeamStatsClass();
  const players: Record<string, PlayerStats> = {};

  home.substitution = 0;
  home.timeout = 0;
  home.challenge = 0;
  away.substitution = 0;
  away.timeout = 0;
  away.challenge = 0;

  let isHomeServing = set.options.serve === "home";

  for (const entry of entries ?? []) {
    if (isRally(entry)) {
      const { win } = entry;
      type Tally = { success: number; error: number };
      const homeStat = home[entry.home.type] as Tally | undefined;
      const awayStat = away[entry.away.type] as Tally | undefined;

      if (homeStat && awayStat) {
        if (win) {
          homeStat.success += 1;
          awayStat.error += 1;
        } else {
          homeStat.error += 1;
          awayStat.success += 1;
        }

        const scorerId = entry.home.player?.id;
        if (scorerId && entry.home.type !== MoveType.UNFORCED) {
          const stats = (players[scorerId] ??= new PlayerStatsClass());
          const moveStat = stats[
            entry.home.type as Exclude<MoveType, MoveType.UNFORCED>
          ] as Tally;
          if (win) moveStat.success += 1;
          else moveStat.error += 1;
        }
      }

      if (win && !isHomeServing) home.rotation += 1;
      isHomeServing = win;
      continue;
    }

    if (entry.type === EntryType.SUBSTITUTION) {
      if (entry.team === Side.AWAY) away.substitution += 1;
      else home.substitution += 1;
    } else if (entry.type === EntryType.TIMEOUT) {
      if (entry.team === Side.AWAY) away.timeout += 1;
      else home.timeout += 1;
    } else if (entry.type === EntryType.CHALLENGE) {
      if (entry.team === Side.AWAY) away.challenge += 1;
      else home.challenge += 1;
    }
  }

  return { home, away, players };
}
