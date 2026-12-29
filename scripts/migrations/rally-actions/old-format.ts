import type { ObjectId } from "mongodb";

type Fields = Record<string, unknown>;

type OldRallySide = {
  score?: number;
  type?: number;
  num?: number;
  player?: { playerId?: ObjectId | null; zone?: number };
};
export type OldEntry = Fields & {
  type?: string;
  seq?: number;
  win?: boolean;
  home?: OldRallySide;
  away?: OldRallySide;
  team?: number;
  players?: { in?: ObjectId | null; out?: ObjectId | null };
};
type OldSlot = Fields & {
  playerId?: ObjectId | null;
  position?: string;
  sub?: {
    playerId?: ObjectId | null;
    entryIndex?: { in?: number; out?: number };
  };
};
export type OldLineup = Fields & {
  starting?: OldSlot[];
  liberos?: OldSlot[];
  substitutes?: OldSlot[];
};
type OldTeam = Fields & {
  name?: string;
  players?: (Fields & { playerId?: ObjectId | null })[];
  lineup?: OldLineup;
};
export type OldSet = Fields & {
  result?: Fields | null;
  startingLineups?: { home?: OldLineup; away?: OldLineup };
  lineups?: { home?: OldLineup; away?: OldLineup };
  entries?: OldEntry[];
};
export type OldMatch = Fields & {
  _id: ObjectId;
  result?: Fields | null;
  info?: Fields & {
    scoring?: {
      setCount?: number | null;
      targetScore?: number;
      decidingSetPoints?: number;
    };
  };
  teams?: { home?: OldTeam; away?: OldTeam };
  sets?: OldSet[];
};

export const RALLY = "Rally";
const SUBSTITUTION = "Substitution";
const OUR_ROTATION_FAULT = { home: 6, away: 12 };
const DEFAULT_MAX_SETS = 3;
const DEFAULT_DECIDING_SET_TARGET_SCORE = 15;
const TEAM_SIDES = ["away", "home"] as const;
const LINEUP_LISTS = ["starting", "liberos", "substitutes"] as const;
const RALLY_SIDE_FIELDS = ["score", "type", "num", "player"];
const SCORING_FIELDS = ["setCount", "targetScore", "decidingSetPoints"];

const SERVING = 1;
const BLOCKING = 2;
const ATTACK = 3;
const RECEPTION = 4;
const DEFENSE = 5;
const SETTING = 6;
const UNFORCED = 7;

type Move = {
  win: boolean;
  type: number;
  outcome: number[];
  action?: string;
};

const MOVES: Move[] = [
  { win: true, type: SERVING, outcome: [6], action: "serve-point" },
  { win: false, type: SERVING, outcome: [9], action: "serve-fault" },
  { win: true, type: BLOCKING, outcome: [5], action: "block-point" },
  { win: false, type: BLOCKING, outcome: [4, 10], action: "block-fault" },
  { win: true, type: ATTACK, outcome: [3, 7], action: "attack-point" },
  { win: false, type: ATTACK, outcome: [2, 11], action: "attack-fault" },
  { win: false, type: RECEPTION, outcome: [0, 12], action: "reception-fault" },
  { win: false, type: DEFENSE, outcome: [4, 13], action: "defense-fault" },
  { win: false, type: SETTING, outcome: [14], action: "setting-fault" },
  { win: true, type: UNFORCED, outcome: [1] },
  { win: true, type: UNFORCED, outcome: [3] },
  { win: true, type: UNFORCED, outcome: [5] },
  { win: true, type: UNFORCED, outcome: [6] },
  { win: true, type: UNFORCED, outcome: [7] },
  { win: true, type: UNFORCED, outcome: [8] },
];
const OPPONENT_ROTATION_FAULT = { home: 12, away: 6 };

type Report = (problem: string) => void;

const unexpectedFields = (value: object, expected: string[]) =>
  Object.keys(value).filter((key) => !expected.includes(key));

function convertScoring(info: OldMatch["info"], report: Report) {
  const { scoring = {}, ...rest } = info ?? {};
  const unknown = unexpectedFields(scoring, SCORING_FIELDS);
  if (unknown.length > 0)
    report(`the scoring settings hold unknown fields: ${unknown.join(", ")}`);
  const isMaxSetsMissing = scoring.setCount === undefined;
  const isDecidingMissing = scoring.decidingSetPoints == null;
  return {
    info: {
      ...rest,
      format: {
        maxSets: isMaxSetsMissing ? DEFAULT_MAX_SETS : scoring.setCount!,
        ...(scoring.targetScore != null && {
          targetScore: scoring.targetScore,
        }),
        decidingSetTargetScore: isDecidingMissing
          ? DEFAULT_DECIDING_SET_TARGET_SCORE
          : scoring.decidingSetPoints!,
      },
    },
    isMaxSetsMissing,
    isDecidingMissing,
  };
}

const convertSlot = ({ playerId, sub: _sub, ...rest }: OldSlot) => ({
  gamePlayerId: playerId ?? null,
  ...rest,
});

const convertLineup = (lineup: OldLineup) => ({
  ...lineup,
  ...Object.fromEntries(
    LINEUP_LISTS.flatMap((list) =>
      lineup[list] ? [[list, lineup[list].map(convertSlot)]] : [],
    ),
  ),
});

const lineupIds = (lineup: OldLineup | undefined) =>
  LINEUP_LISTS.flatMap((list) => lineup?.[list] ?? []).flatMap(({ playerId }) =>
    playerId ? [String(playerId)] : [],
  );

function convertTeam(team: OldTeam, report: Report) {
  const { players, stats: _stats, lineup, ...rest } = team;
  const ids = new Set<string>();
  const converted = (players ?? []).map(
    ({ playerId, stats: _playerStats, ...player }, i) => {
      if (!playerId) report(`match player ${i + 1} has no id`);
      else if (ids.has(String(playerId)))
        report(`two match players have the id ${String(playerId)}`);
      ids.add(String(playerId));
      return { id: playerId, playerId, ...player };
    },
  );
  return {
    ids,
    team: {
      ...rest,
      ...(players && { players: converted }),
      ...(lineup && { lineup: convertLineup(lineup) }),
    },
  };
}

function convertRallySide(
  side: OldRallySide | undefined,
  move: Move,
  report: Report,
) {
  const gamePlayerId = side?.player?.playerId;
  if (!move.action) {
    if (gamePlayerId) report("a side without an action names a player");
    return null;
  }
  return { action: move.action, ...(gamePlayerId && { gamePlayerId }) };
}

function convertRally(entry: OldEntry, report: Report) {
  const { win, home, away, _id, ...rest } = entry;
  const ours = home?.num ?? -1;
  const theirs = away?.num ?? -1;
  const pair = `the pair ${ours}/${theirs}`;
  const homeMove = MOVES[ours];
  const awayMove = MOVES[theirs];

  if (ours === OUR_ROTATION_FAULT.home && theirs === OUR_ROTATION_FAULT.away)
    report("我方輪轉失誤 in the old format has no rule");
  if (!homeMove || !awayMove || !homeMove.outcome.includes(theirs)) {
    report(`${pair} is not in the table of moves`);
    return entry;
  }
  for (const side of [home!, away!]) {
    const unknown = unexpectedFields(side, RALLY_SIDE_FIELDS);
    if (unknown.length > 0)
      report(`a side holds unknown fields: ${unknown.join(", ")}`);
  }
  if (homeMove.win !== win) report(`${pair} belongs to another winner`);
  if (homeMove.type !== home!.type || awayMove.type !== away!.type)
    report(`${pair} belongs to other types of move`);

  if (
    ours === OPPONENT_ROTATION_FAULT.home &&
    theirs === OPPONENT_ROTATION_FAULT.away
  ) {
    if (home!.player?.playerId || away!.player?.playerId)
      report("a rotation fault names a player");
    return { ...rest, away: { action: "rotation-fault" } };
  }
  const homeSide = convertRallySide(home, homeMove, report);
  const awaySide = convertRallySide(away, awayMove, report);
  return {
    ...rest,
    ...(homeSide && { home: homeSide }),
    ...(awaySide && { away: awaySide }),
  };
}

function convertEntry(entry: OldEntry, report: Report) {
  if (entry.type === RALLY) return convertRally(entry, report);
  const side = TEAM_SIDES[entry.team ?? -1];
  if (!side) report(`its team is ${String(entry.team)}`);
  if (entry.type === SUBSTITUTION && !(entry.players?.in && entry.players.out))
    report("a substitution misses a player");
  return { ...entry, team: side };
}

function convertSet(set: OldSet, ids: Set<string>, report: Report) {
  const { lineups: _lineups, startingLineups, entries, ...rest } = set;
  const converted = (entries ?? []).map((entry, i) =>
    convertEntry(entry, (problem) => report(`entry ${i + 1}: ${problem}`)),
  );
  const named = [
    ...lineupIds(startingLineups?.home),
    ...(entries ?? []).flatMap((entry) =>
      entry.type === RALLY
        ? [entry.home?.player?.playerId]
        : entry.team === TEAM_SIDES.indexOf("home")
          ? [entry.players?.in, entry.players?.out]
          : [],
    ),
  ].flatMap((id) => (id ? [String(id)] : []));
  for (const id of new Set(named).difference(ids))
    report(`player ${id} is not a match player`);

  return {
    ...rest,
    ...(startingLineups && {
      startingLineups: Object.fromEntries(
        Object.entries(startingLineups).map(([side, lineup]) => [
          side,
          lineup && convertLineup(lineup),
        ]),
      ),
    }),
    entries: converted,
  };
}

export function convertMatch(match: OldMatch) {
  const problems: string[] = [];
  const report: Report = (problem) => problems.push(problem);
  const { info, teams, sets, ...rest } = match;
  const { isMaxSetsMissing, isDecidingMissing, ...format } = convertScoring(
    info,
    report,
  );
  const home = convertTeam(teams?.home ?? {}, report);
  const away = convertTeam(teams?.away ?? {}, report);
  for (const id of new Set(lineupIds(teams?.home?.lineup)).difference(home.ids))
    report(`the lineup of the match names ${id}, who is not a match player`);

  return {
    match: {
      ...rest,
      ...format,
      teams: {
        ...teams,
        ...(teams?.home && { home: home.team }),
        ...(teams?.away && { away: away.team }),
      },
      sets: (sets ?? []).map((set, i) =>
        convertSet(set, home.ids, (problem) =>
          report(`set ${i + 1}, ${problem}`),
        ),
      ),
    } as Fields & { _id: ObjectId },
    problems,
    isMaxSetsMissing,
    isDecidingMissing,
  };
}

const OLD_FIELDS: [string, (match: OldMatch) => boolean][] = [
  ["info.scoring", ({ info }) => info?.scoring !== undefined],
  [
    "stats",
    ({ teams }) =>
      [teams?.home, teams?.away].some(
        (team) =>
          team?.stats !== undefined ||
          team?.players?.some(({ stats }) => stats !== undefined),
      ),
  ],
  [
    "the current lineup",
    ({ sets }) => !!sets?.some(({ lineups }) => lineups !== undefined),
  ],
  [
    "a lineup of team players",
    ({ teams, sets }) =>
      [
        teams?.home?.lineup,
        ...(sets ?? []).flatMap(({ startingLineups }) => [
          startingLineups?.home,
          startingLineups?.away,
        ]),
      ].some((lineup) =>
        LINEUP_LISTS.some((list) =>
          lineup?.[list]?.some((slot) => "playerId" in slot),
        ),
      ),
  ],
  [
    "a rally with move numbers",
    ({ sets }) =>
      !!sets?.some(({ entries }) =>
        entries?.some(
          ({ type, win, home, away }) =>
            type === RALLY &&
            (win !== undefined ||
              home?.num !== undefined ||
              away?.num !== undefined),
        ),
      ),
  ],
  [
    "a numbered side",
    ({ sets }) =>
      !!sets?.some(({ entries }) =>
        entries?.some(({ team }) => typeof team === "number"),
      ),
  ],
];

const isInNewFormat = ({ info }: OldMatch) => info?.format !== undefined;

const newFieldsOf = ({ teams, sets }: OldMatch) => [
  ...(teams?.home?.players?.some(({ id }) => id !== undefined)
    ? ["match player ids"]
    : []),
  ...(sets?.some(({ entries }) =>
    entries?.some(
      ({ team, home, away }) =>
        typeof team === "string" ||
        [home, away].some((side) => side && "action" in side),
    ),
  )
    ? ["entries of the new format"]
    : []),
];

export function formatOf(match: OldMatch) {
  const isNew = isInNewFormat(match);
  const leftovers = isNew
    ? OLD_FIELDS.filter(([, isIn]) => isIn(match)).map(([name]) => name)
    : newFieldsOf(match);
  return { isNew, leftovers };
}

export type PointsTable = Record<
  "attack" | "block" | "serve" | "opponentError" | "total",
  number
>;

const POINT_SOURCES = [
  ["attack", ATTACK],
  ["block", BLOCKING],
  ["serve", SERVING],
  ["opponentError", UNFORCED],
] as const;

export function oldPointsTable(
  entries: OldEntry[],
  side: "home" | "away",
): PointsTable {
  const won = entries.filter(
    ({ type, win }) => type === RALLY && win === (side === "home"),
  );
  const counts = Object.fromEntries(
    POINT_SOURCES.map(([source, moveType]) => [
      source,
      won.filter((entry) => entry[side]?.type === moveType).length,
    ]),
  ) as Omit<PointsTable, "total">;
  return {
    ...counts,
    total: Object.values(counts).reduce((sum, count) => sum + count, 0),
  };
}

export const oldScores = (entries: OldEntry[]) => {
  let last = { home: 0, away: 0 };
  return entries.map(({ type, home, away }) => {
    if (type === RALLY)
      last = { home: home?.score ?? -1, away: away?.score ?? -1 };
    return last;
  });
};

export const oldCurrentLineup = (lineup: OldLineup | undefined) =>
  lineup &&
  Object.fromEntries(
    LINEUP_LISTS.map((list) => [
      list,
      (lineup[list] ?? []).map(({ playerId, position, sub }) => ({
        player: playerId ? String(playerId) : null,
        position: position ?? null,
        sub: sub?.playerId ? String(sub.playerId) : null,
        in: sub?.entryIndex?.in ?? null,
        out: sub?.entryIndex?.out ?? null,
      })),
    ]),
  );
