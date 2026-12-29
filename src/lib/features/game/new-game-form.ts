import { NEW_PLAYING_FORMAT } from "@/entities/game";
import type { Lineup } from "@/entities/team";
import type {
  LineupListPlayer,
  TMatchInfoForm,
} from "@/lib/features/game/types";
import { withLineupPlayerRemoved } from "@/lib/features/team/lineup";
import type { PlayerView } from "@/lib/features/team/types";
import { startOfDay } from "date-fns";

export const newGameFormDefaults = (homeTeamName = ""): TMatchInfoForm => ({
  name: "",
  teams: { home: { name: homeTeamName }, away: { name: "" } },
  format: NEW_PLAYING_FORMAT,
  location: { city: "", hall: "" },
  time: { date: startOfDay(new Date()), start: "", end: "" },
});

const LINEUP_LISTS = ["starting", "liberos", "substitutes"] as const;

export const matchLineup = (
  lineup: Lineup | undefined,
  players: PlayerView[] | undefined,
): Lineup | undefined => {
  if (!lineup) return undefined;
  const teamIds = new Set(players?.map(({ id }) => id));
  for (const list of LINEUP_LISTS) {
    const entries = lineup[list];
    for (let index = entries.length - 1; index >= 0; index--) {
      const id = entries[index]?.id;
      if (id && !teamIds.has(id))
        lineup = withLineupPlayerRemoved(lineup, list, index);
    }
  }
  return lineup;
};

export const playersInLineup = (
  lineup: Lineup | undefined,
  players: PlayerView[] | undefined,
): LineupListPlayer[] => {
  if (!lineup || !players) return [];
  const byId = new Map(players.map((player) => [player.id, player]));
  return LINEUP_LISTS.flatMap((list) =>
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
  ).sort((a, b) => a.number - b.number);
};

export const newGameBody = ({
  info,
  teamId,
  teamName = "",
  teamNickname,
  players,
  lineup,
}: {
  info: TMatchInfoForm;
  teamId: string;
  teamName?: string;
  teamNickname?: string;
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
        nickname: teams.home.nickname ?? teamNickname,
        players: players.map(({ id, name, number }) => ({
          playerId: id,
          name,
          number,
        })),
        lineup,
      },
      away: teams.away,
    },
  };
};
