import { z } from "zod";

export type ActiveTeamPreference = {
  userId: string;
  teamId: string;
};

const LegacyPreferenceSchema = z.object({
  version: z.literal(1),
  userId: z.string(),
  teamId: z.string(),
});

const PreferencesSchema = z.object({
  userId: z.string().optional(),
  teams: z.record(z.string(), z.string()),
});

export type ActiveTeamPreferences = z.infer<typeof PreferencesSchema>;

export const parseActiveTeamPreferences = (
  raw: unknown,
): ActiveTeamPreferences | null => {
  const result = PreferencesSchema.safeParse(raw);
  if (result.success) return result.data;

  const legacy = LegacyPreferenceSchema.safeParse(raw);
  if (!legacy.success) return null;

  const { userId, teamId } = legacy.data;
  return { userId, teams: { [userId]: teamId } };
};

export const selectActiveTeamPreference = (
  preferences: ActiveTeamPreferences | null,
  userId = preferences?.userId,
): ActiveTeamPreference | null => {
  if (!preferences || !userId || !Object.hasOwn(preferences.teams, userId))
    return null;
  return { userId, teamId: preferences.teams[userId]! };
};

type PreferredTeamStatus = "pending" | "confirmed" | "refused" | "failed";

export type PreferenceState = {
  preference: ActiveTeamPreference | null;
  userId: string | undefined;
  preferredTeamStatus: PreferredTeamStatus;
};

export type ActiveTeamResolutionInput = PreferenceState & {
  joinedTeamIds: string[];
};

export type ActiveTeamResolution =
  | { verification: "pending"; teamId: undefined }
  | { verification: "verified"; teamId: string }
  | { verification: "unused"; teamId: string | undefined };

export const resolveActiveTeam = (
  input: ActiveTeamResolutionInput,
): ActiveTeamResolution => {
  const { preference, userId, preferredTeamStatus } = input;
  if (
    !preference ||
    (userId !== undefined && preference.userId !== userId) ||
    preferredTeamStatus === "refused" ||
    preferredTeamStatus === "failed"
  ) {
    return { teamId: input.joinedTeamIds[0], verification: "unused" };
  }
  if (preferredTeamStatus === "confirmed" && userId !== undefined) {
    return { teamId: preference.teamId, verification: "verified" };
  }
  return { teamId: undefined, verification: "pending" };
};

export type PreferenceAction =
  | { type: "keep" }
  | { type: "discard" | "store"; preference: ActiveTeamPreference };

export type PreferenceActionInput = PreferenceState & {
  teamId: string | undefined;
  loadedTeamId: string | undefined;
};

export const decidePreferenceAction = (
  input: PreferenceActionInput,
): PreferenceAction => {
  const { preference, userId, preferredTeamStatus, teamId, loadedTeamId } =
    input;
  if (userId === undefined) return { type: "keep" };
  if (preference) {
    return preference.userId === userId && preferredTeamStatus === "refused"
      ? { type: "discard", preference }
      : { type: "keep" };
  }
  if (!teamId || teamId !== loadedTeamId) return { type: "keep" };
  return { type: "store", preference: { userId, teamId } };
};
