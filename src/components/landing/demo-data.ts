import {
  EntryType,
  runningScores,
  winnerOf,
  type FaultAction,
  type PointAction,
  type Rally,
} from "@/entities/game";

export const DEMO_GAME_ID = "demo-game";

export const HOME_TEAM = { id: "demo-home", name: "海豚隊" };
export const AWAY_TEAM = { id: "demo-away", name: "獵鷹隊" };

export const HOME_PLAYERS = [
  { id: "p1", name: "陳冠宇", number: 1, position: "S" },
  { id: "p2", name: "林子謙", number: 5, position: "OH" },
  { id: "p3", name: "黃柏翰", number: 7, position: "OH" },
  { id: "p4", name: "張承恩", number: 9, position: "MB" },
  { id: "p5", name: "吳宇軒", number: 11, position: "OP" },
  { id: "p6", name: "李柏諺", number: 14, position: "MB" },
  { id: "p7", name: "王俊傑", number: 3, position: "L" },
];

export const AWAY_PLAYERS = [
  { id: "a1", name: "對手一號", number: 2 },
  { id: "a2", name: "對手二號", number: 4 },
];

const ourPoint = (
  gamePlayerId: string,
  action: PointAction,
  fault: FaultAction,
): Rally => ({ home: { action, gamePlayerId }, away: { action: fault } });

const theirPoint = (
  gamePlayerId: string,
  fault: FaultAction,
  action: PointAction,
): Rally => ({
  home: { action: fault, gamePlayerId },
  away: { action },
});

const ourFault = (gamePlayerId: string, action: FaultAction): Rally => ({
  home: { action, gamePlayerId },
});

const theirFault = (action: FaultAction): Rally => ({ away: { action } });

export const SENT_RALLY = {
  player: "p3",
  point: "attack-point",
  fault: "defense-fault",
} as const;

const OPENING: Rally[] = [
  ourPoint("p3", "attack-point", "block-fault"),
  ourFault("p2", "attack-fault"),
  ourPoint("p1", "serve-point", "reception-fault"),
  ourPoint("p3", "attack-point", "defense-fault"),
  ourFault("p5", "serve-fault"),
  theirPoint("p7", "defense-fault", "attack-point"),
  ourPoint("p6", "block-point", "attack-fault"),
  theirFault("serve-fault"),
  theirPoint("p7", "reception-fault", "serve-point"),
  theirPoint("p2", "block-fault", "attack-point"),
  theirFault("defense-fault"),
  theirFault("attack-fault"),
];

const TAIL = "LLLWLLWLLLWWWLWWLWLLWWLWWLWLWWLWW";
const WINS = [
  ourPoint("p2", "attack-point", "block-fault"),
  ourPoint("p6", "block-point", "attack-fault"),
  theirFault("block-fault"),
  ourPoint("p1", "serve-point", "reception-fault"),
  ourPoint("p5", "attack-point", "defense-fault"),
];
const LOSSES = [
  theirPoint("p7", "reception-fault", "serve-point"),
  theirPoint("p3", "attack-fault", "block-point"),
  theirPoint("p7", "defense-fault", "attack-point"),
  ourFault("p2", "serve-fault"),
];

let winIndex = 0;
let lossIndex = 0;
export const SET_RALLIES: Rally[] = [
  ...OPENING,
  ourPoint(SENT_RALLY.player, SENT_RALLY.point, SENT_RALLY.fault),
  ...[...TAIL].map((outcome) =>
    outcome === "W"
      ? WINS[winIndex++ % WINS.length]!
      : LOSSES[lossIndex++ % LOSSES.length]!,
  ),
];

export const SEED_COUNT = OPENING.length;

export const RALLY_BEAT_MS = 2200;

const SCORES = runningScores(
  SET_RALLIES.map((rally) => ({ type: EntryType.RALLY, ...rally })),
);

export const FOLDED_RALLIES = SET_RALLIES.map((rally, i) => ({
  rally,
  homeWon: winnerOf(rally) === "home",
  score: SCORES[i]!,
}));

const DIFF_SERIES = [0, ...SCORES.map(({ home, away }) => home - away)];

export const diffsAt = (rallies: number) => DIFF_SERIES.slice(0, rallies + 1);
