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

type LineupReplay<T extends LineupEntry> = {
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

export function replayLineups<T extends LineupEntry>(
  startingLineups: SetLineups,
  entries: readonly T[],
): LineupReplay<T> {
  let lineups: CurrentLineups = startingLineups;
  let firstInvalid: T | undefined;

  for (const entry of [...entries].sort((a, b) => a.seq - b.seq)) {
    if (entry.type !== EntryType.SUBSTITUTION || !entry.players) continue;

    const side = entry.team ?? "home";
    const next = applySubstitution(lineups[side], entry.players, entry.seq);
    if (next) lineups = { ...lineups, [side]: next };
    else firstInvalid ??= entry;
  }

  return { lineups, firstInvalid };
}

const currentLineups = (set: {
  startingLineups: SetLineups;
  entries: readonly LineupEntry[];
}): CurrentLineups => replayLineups(set.startingLineups, set.entries).lineups;

type SetAtEntry = {
  options: { serve: TeamSide };
  entries: readonly (DerivableEntry & LineupEntry)[];
  startingLineups: SetLineups;
};

type CourtPlayer = SetLineupPlayer & {
  sub?: {
    gamePlayerId: string | null;
    entryIndex?: { in?: number; out?: number };
  };
};

const COURT_POSITIONS = 6;

const MANUAL_LIBERO_REPLACE_MODE = 0;

export type CourtRow = "front" | "back";

export const rowOfCourtPosition = (courtPosition: number): CourtRow =>
  courtPosition === 1 || courtPosition >= 5 ? "back" : "front";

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

const courtPlayerBefore =
  (seq: number) =>
  ({ gamePlayerId, position, sub }: CurrentLineupPlayer): CourtPlayer => {
    const enteredAt = sub?.entryIndex.in;
    const leftAt = sub?.entryIndex.out;
    const hasEntered = (enteredAt ?? Infinity) < seq;
    const isCurrentSubstitute = enteredAt !== undefined && leftAt === undefined;
    const isSubstituteThen = hasEntered && (leftAt ?? Infinity) >= seq;
    const isStillSo = isCurrentSubstitute === isSubstituteThen;
    const other = sub?.gamePlayerId ?? null;

    return {
      gamePlayerId: isStillSo ? gamePlayerId : other,
      position,
      sub: {
        gamePlayerId: hasEntered ? (isStillSo ? other : gamePlayerId) : null,
        entryIndex: sub?.entryIndex,
      },
    };
  };

export function lineupAtEntry(
  set: SetAtEntry,
  entryIndex: number,
  isServing: boolean,
): { starting: CourtPlayer[]; liberos: CourtPlayer[] } {
  const { starting: current, liberos, options } = currentLineups(set).home;
  const starting = rotate(
    entryIndex === set.entries.length
      ? current
      : current.map(courtPlayerBefore(seqAt(set.entries, entryIndex))),
    set,
    set.entries.slice(0, entryIndex),
  );

  if (options.liberoReplaceMode === MANUAL_LIBERO_REPLACE_MODE)
    return { starting, liberos };

  const replacedAt = starting.findIndex(
    (player, index) =>
      player.position === options.liberoReplacePosition &&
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
  set: Pick<SetAtEntry, "entries" | "startingLineups">,
  entryIndex: number,
  playerId: string | null | undefined,
): (string | null | undefined)[] {
  const lineup = currentLineups(set).home;
  return entryIndex === set.entries.length
    ? substituteIdsWhileRecording(lineup, playerId)
    : substituteIdsWhileEditing(
        lineup,
        playerId,
        seqAt(set.entries, entryIndex),
      );
}
