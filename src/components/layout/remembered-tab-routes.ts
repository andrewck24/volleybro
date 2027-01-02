import type { Tab } from "@/components/layout/tab-container";

export const tabRoutes: Partial<Record<Tab, string>> = {};

export function forgetTeamRoute(teamId: string) {
  const root = `/team/${encodeURIComponent(teamId)}`;
  const route = tabRoutes.team;
  if (route === root || route?.startsWith(`${root}/`)) delete tabRoutes.team;
}
