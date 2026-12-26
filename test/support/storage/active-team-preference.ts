import { localStorageActiveTeamPreference } from "@/lib/features/team/active-team-preference-storage";

export const ACTIVE_TEAM_PREFERENCE_KEY = "active-team-preference";

export const seedActiveTeamPreference = (userId: string, teamId: string) => {
  const marker = crypto.randomUUID();
  localStorage.setItem("active-team-sign-in", marker);
  localStorage.setItem("active-team-account", `${marker}:${userId}`);
  localStorage.setItem(`${ACTIVE_TEAM_PREFERENCE_KEY}:${userId}`, teamId);
};

export const storedActiveTeamPreference = (userId = "user-1") => {
  const teamId = localStorageActiveTeamPreference.loadTeam(userId);
  return teamId === undefined ? null : storedPreferenceOf(userId, teamId);
};

export const storedPreferenceOf = (userId: string, teamId: string) => ({
  userId,
  teamId,
});
