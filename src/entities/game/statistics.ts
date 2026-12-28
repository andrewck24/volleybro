import { isRally } from "./scoring";
import { EntryType, MoveType, Side, type DerivableEntry } from "./types";

type PlayerStatsMoveType = Exclude<MoveType, MoveType.UNFORCED>;

type PlayerStats = {
  [key in PlayerStatsMoveType]: {
    success: number;
    error: number;
  };
};

class PlayerStatsClass implements PlayerStats {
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
export type TeamStats = PlayerStats & {
  [MoveType.UNFORCED]: { success: number; error: number };
  rotation: number;
  timeout: number;
  substitution: number;
  challenge: number;
};

class TeamStatsClass implements TeamStats {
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

        const homeMovePlayerId = entry.home.player?.id;
        if (homeMovePlayerId && entry.home.type !== MoveType.UNFORCED) {
          const stats = (players[homeMovePlayerId] ??= new PlayerStatsClass());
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
