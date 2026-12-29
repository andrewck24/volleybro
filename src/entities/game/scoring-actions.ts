import type { CourtRow } from "./lineups";
import { MoveType } from "./types";

export type ScoringMove = {
  num: number;
  win: boolean;
  type: MoveType;
  text: string;
  outcome: number[];
};

export const scoringMoves: ScoringMove[] = [
  {
    num: 0,
    win: true,
    type: MoveType.SERVING,
    text: "發球",
    outcome: [6],
  },
  {
    num: 1,
    win: false,
    type: MoveType.SERVING,
    text: "發球",
    outcome: [9],
  },
  {
    num: 2,
    win: true,
    type: MoveType.BLOCKING,
    text: "攔網",
    outcome: [5],
  },
  {
    num: 3,
    win: false,
    type: MoveType.BLOCKING,
    text: "攔網",
    outcome: [4, 10],
  },
  {
    num: 4,
    win: true,
    type: MoveType.ATTACK,
    text: "攻擊",
    outcome: [3, 7],
  },
  {
    num: 5,
    win: false,
    type: MoveType.ATTACK,
    text: "攻擊",
    outcome: [2, 11],
  },
  {
    num: 6,
    win: false,
    type: MoveType.RECEPTION,
    text: "接發",
    outcome: [0, 12],
  },
  {
    num: 7,
    win: false,
    type: MoveType.DEFENSE,
    text: "防守",
    outcome: [4, 13],
  },
  {
    num: 8,
    win: false,
    type: MoveType.SETTING,
    text: "二傳",
    outcome: [14],
  },
  {
    num: 9,
    win: true,
    type: MoveType.UNFORCED,
    text: "發球",
    outcome: [1],
  },
  {
    num: 10,
    win: true,
    type: MoveType.UNFORCED,
    text: "攔網",
    outcome: [3],
  },
  {
    num: 11,
    win: true,
    type: MoveType.UNFORCED,
    text: "攻擊",
    outcome: [5],
  },
  {
    num: 12,
    win: true,
    type: MoveType.UNFORCED,
    text: "輪轉",
    outcome: [6],
  },
  {
    num: 13,
    win: true,
    type: MoveType.UNFORCED,
    text: "防守",
    outcome: [7],
  },
  {
    num: 14,
    win: true,
    type: MoveType.UNFORCED,
    text: "二傳",
    outcome: [8],
  },
];

const frontRowScoringMoves: ScoringMove[] = scoringMoves.slice(2, 9);

const backRowScoringMoves: ScoringMove[] = scoringMoves
  .slice(0, 2)
  .concat(scoringMoves.slice(4, 9));

export const scoringMovesAt = (row: CourtRow): ScoringMove[] =>
  row === "back" ? backRowScoringMoves : frontRowScoringMoves;

export const opponentErrorMoves: ScoringMove[] = [
  ...scoringMoves.slice(9, 12),
  ...scoringMoves.slice(13),
  ...scoringMoves.slice(12, 13),
];
