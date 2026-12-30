import type { Game } from "@/entities/game";
import { Position } from "@/entities/player";
import { createGame } from "./entities";

const PLAYERS = [
  { id: "p1", number: 11, name: "王小明" },
  { id: "p2", number: 12, name: "陳大文" },
  { id: "p3", number: 13 },
  { id: "p4", number: 14, name: "林小華" },
  { id: "p5", number: 15, name: "張小強" },
  { id: "p6", number: 16, name: "李小龍" },
];
export const BACK = 11;
export const FRONT = 13;

const base = createGame();
const [firstSet] = base.sets;

export const gameOf = (entries: Game["sets"][number]["entries"] = []) =>
  createGame({
    result: null,
    teams: {
      ...base.teams,
      home: { ...base.teams.home, players: PLAYERS },
    },
    sets: [
      {
        ...firstSet!,
        result: null,
        options: { ...firstSet!.options, serve: "home" },
        startingLineups: {
          home: {
            ...firstSet!.startingLineups.home,
            starting: PLAYERS.map(({ id }) => ({
              gamePlayerId: id,
              position: Position.OH,
            })),
            liberos: [],
          },
        },
        entries,
      },
    ],
  });

export const by = (action: string, gamePlayerId = "p1") => ({
  action,
  gamePlayerId,
});

export const ourPoint = (
  action: string,
  gamePlayerId: string,
  fault?: string,
) => ({
  home: by(action, gamePlayerId),
  ...(fault && { away: { action: fault } }),
});
