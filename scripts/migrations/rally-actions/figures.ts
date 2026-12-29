import { isDeepStrictEqual } from "node:util";
import type { App } from "./app.ts";
import {
  type OldMatch,
  oldCurrentLineup,
  oldPointsTable,
  oldScores,
  type PointsTable,
  RALLY,
} from "./old-format.ts";

export type Side = "home" | "away";
export type Score = Record<Side, number>;
export type MatchWinner = { winner: string; endedBy: string } | null;

type Slot = {
  gamePlayerId: string | null;
  position?: string;
  sub?: {
    gamePlayerId: string | null;
    entryIndex?: { in?: number; out?: number };
  };
};
type Lineup = Record<"starting" | "liberos" | "substitutes", Slot[]>;
export type NewMatch = {
  id: string;
  teamId: string;
  result: MatchWinner;
  sets: {
    result: MatchWinner;
    startingLineups: { home: Lineup; away?: Lineup };
    entries: {
      type: string;
      seq: number;
      home?: { action: string };
      away?: { action: string };
    }[];
  }[];
};

const SIDES = ["home", "away"] as const;
const COURT_PLACES = 6;

export const resultOf = (result: unknown) => {
  const { winner, endedBy } = (result ?? {}) as Partial<
    NonNullable<MatchWinner>
  >;
  return result ? { winner, endedBy } : null;
};

const newCurrentLineup = (lineup: Lineup | undefined) =>
  lineup &&
  Object.fromEntries(
    (["starting", "liberos", "substitutes"] as const).map((list) => [
      list,
      lineup[list].map(({ gamePlayerId, position, sub }) => ({
        player: gamePlayerId,
        position: position ?? null,
        sub: sub?.gamePlayerId ?? null,
        in: sub?.entryIndex?.in ?? null,
        out: sub?.entryIndex?.out ?? null,
      })),
    ]),
  );

type SetFigures = {
  winners: (string | null)[];
  "running score": Score[];
  "current lineup": unknown;
  "points table": Record<Side, PointsTable>;
  result: unknown;
};
export type Figures = { sets: SetFigures[]; result: unknown };

export const oldFigures = ({ sets, result }: OldMatch): Figures => ({
  result: resultOf(result),
  sets: (sets ?? []).map(({ entries = [], lineups, ...set }) => ({
    winners: entries.map(({ type, win }) =>
      type === RALLY ? (win ? "home" : "away") : null,
    ),
    "running score": oldScores(entries),
    "current lineup":
      lineups && SIDES.map((side) => oldCurrentLineup(lineups[side])),
    "points table": {
      home: oldPointsTable(entries, "home"),
      away: oldPointsTable(entries, "away"),
    },
    result: resultOf(set.result),
  })),
});

export function newFigures(app: App, match: NewMatch): Figures {
  const results = app.deriveGameResults(match);
  return {
    result: resultOf(results.result),
    sets: match.sets.map((set, i) => {
      const stats = app.deriveSetStats(set.entries, set);
      const { lineups } = app.replayLineups(set.startingLineups, set.entries);
      const pointsOf = (side: Side) => {
        const { actions, opponentError } = stats[side];
        const counts = {
          attack: actions["attack-point"]!,
          block: actions["block-point"]!,
          serve: actions["serve-point"]!,
          opponentError,
        };
        return {
          ...counts,
          total: Object.values(counts).reduce((sum, count) => sum + count, 0),
        };
      };
      return {
        winners: set.entries.map((entry) =>
          entry.type === RALLY ? app.winnerOf(entry) : null,
        ),
        "running score": app.runningScores(set.entries),
        "current lineup": SIDES.map((side) => newCurrentLineup(lineups[side])),
        "points table": { home: pointsOf("home"), away: pointsOf("away") },
        result: resultOf(results.sets[i]),
      };
    }),
  };
}

export function differences(before: Figures, after: Figures): string[] {
  const inSets = before.sets.flatMap((set, i) =>
    (Object.keys(set) as (keyof SetFigures)[])
      .filter(
        (name) =>
          set[name] !== undefined &&
          !isDeepStrictEqual(set[name], after.sets[i]?.[name]),
      )
      .map((name) => `set ${i + 1}: the ${name} differs`),
  );
  return isDeepStrictEqual(before.result, after.result)
    ? inSets
    : [...inSets, "the result of the match differs"];
}

export function unlistedRallies(app: App, { sets }: NewMatch): string[] {
  return sets.flatMap(({ entries }, i) =>
    entries.flatMap((entry, j) =>
      entry.type === RALLY && !app.isAllowedRally(entry)
        ? [`set ${i + 1}, entry ${j + 1}: the app does not allow this rally`]
        : [],
    ),
  );
}

export function countZones(app: App, before: OldMatch, after: NewMatch) {
  const zones = (before.sets ?? []).flatMap(({ entries = [] }, i) =>
    entries.flatMap(({ type, home }, j) => {
      const { playerId, zone } = home?.player ?? {};
      if (type !== RALLY || !playerId || zone == null) return [];
      const set = after.sets[i]!;
      const { starting } = app.lineupAtEntry(
        set,
        j,
        app.isHomeServingAtEntry(set, j),
      );
      return starting[zone - 1]?.gamePlayerId === String(playerId);
    }),
  );
  return {
    compared: zones.length,
    different: zones.filter((isEqual) => !isEqual).length,
  };
}

export const emptyStartingPlaces = ({ sets }: NewMatch) =>
  sets.filter(
    ({ startingLineups: { home } }) =>
      home.starting.filter(({ gamePlayerId }) => gamePlayerId).length <
      COURT_PLACES,
  ).length;
