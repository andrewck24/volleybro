import { ValidationError, GameReason } from "@/entities/errors";
import type { Lineup, LineupPlayer } from "@/entities/team";
import { deriveSetStats } from "./statistics";
import {
  EntryType,
  Side,
  type DerivableEntry,
  type GamePlayer,
  type SetLineups,
} from "./types";

export function validateLineupPlayers(
  lineup: Lineup,
  roster: readonly Pick<GamePlayer, "id">[],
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

export function recomputeLineups<T extends LineupEntry>(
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

type SetAtEntry = {
  options: { serve: "home" | "away" };
  entries: readonly (DerivableEntry & { seq: number })[];
  lineups: SetLineups;
};

type CourtPlayer = Pick<LineupPlayer, "id" | "position"> & {
  sub?: { id: string | null; entryIndex?: { in?: number; out?: number } };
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

  const playerThen = ({ id, position, sub }: LineupPlayer): CourtPlayer => {
    const enteredAt = sub?.entryIndex?.in;
    const leftAt = sub?.entryIndex?.out;
    const hasEntered = (enteredAt ?? Infinity) < seq;
    const isCurrentSubstitute = enteredAt !== undefined && leftAt === undefined;
    const isSubstituteThen = hasEntered && (leftAt ?? Infinity) >= seq;
    const isAsStored = isCurrentSubstitute === isSubstituteThen;
    const onCourt = isAsStored ? id : (sub?.id ?? null);
    const offCourt = isAsStored ? (sub?.id ?? null) : id;

    return {
      id: onCourt,
      position,
      sub: {
        id: hasEntered ? offCourt : null,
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

const usedPlayerIds = (starting: LineupPlayer[]) =>
  new Set([
    ...starting.map((p) => p.id),
    ...starting.map((p) => p.sub?.id).filter(Boolean),
  ]);

function benchIds({ starting, substitutes }: Lineup) {
  const used = usedPlayerIds(starting);
  return substitutes.map((p) => p.id).filter((id) => !used.has(id));
}

function substituteIdsWhileRecording(
  lineup: Lineup,
  playerId: string | null | undefined,
) {
  const player = lineup.starting.find((p) => p.id === playerId);

  if (player?.sub?.entryIndex?.out !== undefined) return [];
  if (player?.sub?.entryIndex?.in !== undefined) return [player.sub.id];

  return benchIds(lineup);
}

function substituteIdsWhileEditing(
  lineup: Lineup,
  playerId: string | null | undefined,
  seq: number,
) {
  const player =
    lineup.starting.find((p) => p.id === playerId) ||
    lineup.starting.find((p) => p.sub?.id === playerId);

  if (!player) return [];

  const { sub } = player;

  if ((sub?.entryIndex?.out ?? Infinity) < seq) return [];

  if ((sub?.entryIndex?.in ?? Infinity) < seq)
    return [sub?.entryIndex?.out !== undefined ? player.id : sub?.id];

  const available = benchIds(lineup);
  if (sub?.entryIndex?.in !== undefined)
    available.push(sub.entryIndex.out !== undefined ? sub.id : player.id);

  return available;
}

export function substituteIdsAtEntry(
  set: {
    entries: readonly { seq: number }[];
    lineups: SetLineups;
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
