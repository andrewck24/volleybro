import { ValidationError, GameReason } from "@/entities/errors";
import type { Lineup } from "@/entities/team";
import { deriveSetStats } from "./statistics";
import {
  EntryType,
  type CurrentLineup,
  type CurrentLineupPlayer,
  type CurrentLineups,
  type DerivableEntry,
  type SetLineup,
  type SetLineupPlayer,
  type SetLineups,
  type TeamSide,
} from "./types";

type Roster = readonly { id: string }[];

function assertOnRoster(ids: readonly (string | null)[], roster: Roster) {
  const rosterIds = new Set(roster.map(({ id }) => id));
  if (ids.some((id) => id !== null && !rosterIds.has(id)))
    throw new ValidationError(
      GameReason.STALE_LINEUP,
      "Lineup references a player not on the team roster",
    );
}

const playersOf = <P>(lineup: {
  starting: P[];
  liberos: P[];
  substitutes: P[];
}): P[] => [...lineup.starting, ...lineup.liberos, ...lineup.substitutes];

export const validateLineupPlayers = (lineup: Lineup, roster: Roster) =>
  assertOnRoster(
    playersOf(lineup).flatMap(({ id, sub }) => [id, sub?.id ?? null]),
    roster,
  );

export const validateSetLineupPlayers = (lineup: SetLineup, roster: Roster) =>
  assertOnRoster(
    playersOf(lineup).map(({ gamePlayerId }) => gamePlayerId),
    roster,
  );

export type LineupEntry = {
  type: EntryType;
  seq: number;
  team?: TeamSide;
  players?: { in: string; out: string };
};

type LineupRecomputation<T extends LineupEntry> = {
  lineups: CurrentLineups;
  firstInvalid?: T;
};

function applySubstitution(
  lineup: CurrentLineup | undefined,
  players: { in: string; out: string },
  seq: number,
): CurrentLineup | null {
  const starterAt = lineup?.starting.findIndex(
    (p) => p.gamePlayerId === players.out,
  );
  const benchAt = lineup?.substitutes.findIndex(
    (p) => p.gamePlayerId === players.in,
  );
  if (!lineup || starterAt === undefined || benchAt === undefined) return null;
  const starter = lineup.starting[starterAt];
  const bench = lineup.substitutes[benchAt];
  if (!starter || !bench) return null;

  const swapped = (
    player: CurrentLineupPlayer,
    gamePlayerId: string,
    other: string,
  ): CurrentLineupPlayer => ({
    ...player,
    gamePlayerId,
    sub: {
      gamePlayerId: other,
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

export function recomputeLineups<T extends LineupEntry>(
  startingLineups: SetLineups,
  entries: readonly T[],
): LineupRecomputation<T> {
  let lineups: CurrentLineups = startingLineups;

  for (const entry of [...entries].sort((a, b) => a.seq - b.seq)) {
    if (entry.type !== EntryType.SUBSTITUTION || !entry.players) continue;

    const side = entry.team ?? "home";
    const next = applySubstitution(lineups[side], entry.players, entry.seq);
    if (!next) return { lineups, firstInvalid: entry };
    lineups = { ...lineups, [side]: next };
  }

  return { lineups };
}

type SetAtEntry = {
  options: { serve: TeamSide };
  entries: readonly (DerivableEntry & { seq: number })[];
  lineups: CurrentLineups;
};

type CourtPlayer = SetLineupPlayer & {
  sub?: {
    gamePlayerId: string | null;
    entryIndex?: { in?: number; out?: number };
  };
};

const COURT_POSITIONS = 6;

export type CourtRow = "front" | "back";

export const rowOfZone = (zone: number): CourtRow =>
  zone === 1 || zone >= 5 ? "back" : "front";

const seqAt = (entries: readonly { seq: number }[], index: number) =>
  entries[index]?.seq ?? index;

function rotate(
  starting: CourtPlayer[],
  set: SetAtEntry,
  entries: SetAtEntry["entries"],
): CourtPlayer[] {
  const { rotation } = deriveSetStats(entries, set).home;
  const turns = rotation % COURT_POSITIONS;
  return [...starting.slice(turns), ...starting.slice(0, turns)];
}

function recordedCourt(set: SetAtEntry) {
  const { starting, liberos } = structuredClone(set.lineups.home);
  return { starting: rotate(starting, set, set.entries), liberos };
}

function editedCourt(set: SetAtEntry, entryIndex: number) {
  const seq = seqAt(set.entries, entryIndex);
  const { starting, liberos } = structuredClone(set.lineups.home);

  const playerThen = ({
    gamePlayerId,
    position,
    sub,
  }: CurrentLineupPlayer): CourtPlayer => {
    const enteredAt = sub?.entryIndex?.in;
    const leftAt = sub?.entryIndex?.out;
    const hasEntered = (enteredAt ?? Infinity) < seq;
    const isCurrentSubstitute = enteredAt !== undefined && leftAt === undefined;
    const isSubstituteThen = hasEntered && (leftAt ?? Infinity) >= seq;
    const isAsStored = isCurrentSubstitute === isSubstituteThen;
    const onCourt = isAsStored ? gamePlayerId : (sub?.gamePlayerId ?? null);
    const offCourt = isAsStored ? (sub?.gamePlayerId ?? null) : gamePlayerId;

    return {
      gamePlayerId: onCourt,
      position,
      sub: {
        gamePlayerId: hasEntered ? offCourt : null,
        entryIndex: sub?.entryIndex,
      },
    };
  };

  return {
    starting: rotate(
      starting.map(playerThen),
      set,
      set.entries.slice(0, entryIndex),
    ),
    liberos: liberos.map(playerThen),
  };
}

export function lineupAtEntry(
  set: SetAtEntry,
  entryIndex: number,
  isServing: boolean,
): { starting: CourtPlayer[]; liberos: CourtPlayer[] } {
  const { starting, liberos } =
    entryIndex === set.entries.length
      ? recordedCourt(set)
      : editedCourt(set, entryIndex);

  const replacedAt = starting.findIndex(
    (player, index) =>
      player.position === set.lineups.home.options.liberoReplacePosition &&
      ((index === 0 && !isServing) || index >= 4),
  );
  const libero = liberos[0];
  const replaced = starting[replacedAt];
  if (!libero || !replaced) return { starting, liberos };

  return {
    starting: starting.map((p, i) => (i === replacedAt ? libero : p)),
    liberos: [replaced, ...liberos.slice(1)],
  };
}

const usedPlayerIds = (starting: CurrentLineupPlayer[]) =>
  new Set([
    ...starting.map((p) => p.gamePlayerId),
    ...starting.map((p) => p.sub?.gamePlayerId).filter(Boolean),
  ]);

function benchIds({ starting, substitutes }: CurrentLineup) {
  const used = usedPlayerIds(starting);
  return substitutes.map((p) => p.gamePlayerId).filter((id) => !used.has(id));
}

function substituteIdsWhileRecording(
  lineup: CurrentLineup,
  playerId: string | null | undefined,
) {
  const player = lineup.starting.find((p) => p.gamePlayerId === playerId);

  if (player?.sub?.entryIndex?.out !== undefined) return [];
  if (player?.sub?.entryIndex?.in !== undefined)
    return [player.sub.gamePlayerId];

  return benchIds(lineup);
}

function substituteIdsWhileEditing(
  lineup: CurrentLineup,
  playerId: string | null | undefined,
  seq: number,
) {
  const player =
    lineup.starting.find((p) => p.gamePlayerId === playerId) ||
    lineup.starting.find((p) => p.sub?.gamePlayerId === playerId);

  if (!player) return [];

  const { sub } = player;

  if ((sub?.entryIndex?.out ?? Infinity) < seq) return [];

  if ((sub?.entryIndex?.in ?? Infinity) < seq)
    return [
      sub?.entryIndex?.out !== undefined
        ? player.gamePlayerId
        : sub?.gamePlayerId,
    ];

  const available = benchIds(lineup);
  if (sub?.entryIndex?.in !== undefined)
    available.push(
      sub.entryIndex.out !== undefined ? sub.gamePlayerId : player.gamePlayerId,
    );

  return available;
}

export function substituteIdsAtEntry(
  set: {
    entries: readonly { seq: number }[];
    lineups: CurrentLineups;
  },
  entryIndex: number,
  playerId: string | null | undefined,
): (string | null | undefined)[] {
  return entryIndex === set.entries.length
    ? substituteIdsWhileRecording(set.lineups.home, playerId)
    : substituteIdsWhileEditing(
        set.lineups.home,
        playerId,
        seqAt(set.entries, entryIndex),
      );
}
