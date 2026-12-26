import { selectActiveTeamPreference } from "@/lib/features/team/active-team-preference";
import { localStorageActiveTeamPreference } from "@/lib/features/team/active-team-preference-storage";

export const ACTIVE_TEAM_PREFERENCE_KEY = "active-team-preference";

export const seedActiveTeamPreference = (userId: string, teamId: string) =>
  localStorage.setItem(
    ACTIVE_TEAM_PREFERENCE_KEY,
    JSON.stringify({ version: 1, userId, teamId }),
  );

export const storedActiveTeamPreference = (userId = "user-1") =>
  selectActiveTeamPreference(localStorageActiveTeamPreference.load(), userId);

export const storedPreferenceOf = (userId: string, teamId: string) => ({
  userId,
  teamId,
});
