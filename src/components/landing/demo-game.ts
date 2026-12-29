import {
  AWAY_PLAYERS,
  AWAY_TEAM,
  DEMO_GAME_ID,
  HOME_PLAYERS,
  HOME_TEAM,
  SEED_COUNT,
} from "@/components/landing/demo-data";
import { entriesOf } from "@/components/landing/demo-entries";
import { NEW_PLAYING_FORMAT } from "@/entities/game";
import { Position } from "@/entities/team";
import type { GameView } from "@/lib/features/game/types";

const side = (name: string, id: string) => ({ id, name, staffs: [] });

const lineupPlayer = (gamePlayerId: string, position: Position) => ({
  gamePlayerId,
  position,
});

const startingLineups = {
  home: {
    options: {
      liberoReplaceMode: 0 as const,
      liberoReplacePosition: Position.NONE as const,
    },
    starting: HOME_PLAYERS.slice(0, 6).map((player) =>
      lineupPlayer(player.id, player.position as Position),
    ),
    liberos: [lineupPlayer("p7", Position.L)],
    substitutes: [],
  },
};

export const demoGame: GameView = {
  id: DEMO_GAME_ID,
  result: null,
  teamId: HOME_TEAM.id,
  info: { name: "示範賽", format: NEW_PLAYING_FORMAT },
  teams: {
    home: { ...side(HOME_TEAM.name, HOME_TEAM.id), players: HOME_PLAYERS },
    away: { ...side(AWAY_TEAM.name, AWAY_TEAM.id), players: AWAY_PLAYERS },
  },
  sets: [
    {
      result: null,
      targetScore: NEW_PLAYING_FORMAT.targetScore,
      options: { serve: "home" },
      startingLineups,
      lineups: startingLineups,
      entries: entriesOf("seed", SEED_COUNT),
    },
  ],
};
