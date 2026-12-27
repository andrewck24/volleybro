type TeamNames = { home: string; away: string };
type TeamIdentity = { name: string; nickname?: string };

export type { TeamNames };

export const getTeamNames = (
  game: { teams: { home: TeamIdentity; away: TeamIdentity } } | undefined,
): TeamNames => ({
  home: game?.teams.home?.nickname || game?.teams.home?.name || "我方",
  away: game?.teams.away?.nickname || game?.teams.away?.name || "對手",
});
