import { NEW_MATCH_SCORING } from "@/entities/game";
import type { Lineup } from "@/entities/team";
import type {
  LineupListPlayer,
  TMatchInfoForm,
} from "@/lib/features/game/types";
import type { PlayerView } from "@/lib/features/team/types";
import { startOfDay } from "date-fns";

export const newGameFormDefaults = (homeTeamName = ""): TMatchInfoForm => ({
  name: "",
  teams: { home: { name: homeTeamName }, away: { name: "" } },
  scoring: NEW_MATCH_SCORING,
  location: { city: "", hall: "" },
  time: { date: startOfDay(new Date()), start: "", end: "" },
});

export const playersInLineup = (
  lineup: Lineup | undefined,
  players: PlayerView[] | undefined,
): LineupListPlayer[] => {
  if (!lineup || !players) return [];
  const byId = new Map(players.map((player) => [player.id, player]));
  const lists = ["starting", "liberos", "substitutes"] as const;
  return lists
    .flatMap((list) =>
      lineup[list].flatMap(({ id }) => {
        const player = id && byId.get(id);
        return player
          ? [
              {
                id: player.id,
                name: player.name,
                number: player.number ?? 0,
                list,
              },
            ]
          : [];
      }),
    )
    .sort((a, b) => a.number - b.number);
};

export const newGameBody = ({
  info,
  teamId,
  teamName = "",
  players,
  lineup,
}: {
  info: TMatchInfoForm;
  teamId: string;
  teamName?: string;
  players: LineupListPlayer[];
  lineup?: Lineup;
}) => {
  const { teams, phase, division, category, ...matchInfo } = info;

  return {
    info: {
      ...matchInfo,
      phase: phase || undefined,
      division: division || undefined,
      category: category || undefined,
    },
    teams: {
      home: {
        id: teamId,
        name: teams.home.name || teamName,
        players: players.map(({ list: _list, ...player }) => player),
        lineup,
      },
      away: teams.away,
    },
  };
};
