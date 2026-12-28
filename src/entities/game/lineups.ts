import { ValidationError, GameReason } from "@/entities/errors";
import type { Lineup, LineupPlayer } from "@/entities/team";
import { EntryType, Side, type GamePlayer, type SetLineups } from "./types";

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
