import { Position } from "@/entities/player";
import { createGame } from "./entities";
import { createRecordedRally } from "./entries";

export const rally = createRecordedRally({
  id: "e1",
  home: { action: "serve-point", gamePlayerId: "p1" },
  away: { action: "reception-fault" },
});

const base = createGame();
const [firstSet] = base.sets;

const startingLineups = {
  home: {
    ...firstSet!.startingLineups.home,
    starting: [{ gamePlayerId: "p1", position: Position.OH }],
  },
};

export const game = createGame({
  teams: {
    ...base.teams,
    home: {
      ...base.teams.home,
      players: [{ id: "p1", name: "選手一", number: 4 }],
    },
  },
  sets: [
    {
      ...firstSet!,
      startingLineups,
      entries: [rally],
    },
  ],
});
