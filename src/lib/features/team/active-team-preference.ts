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

export const parseLegacyActiveTeamPreference = (
  raw: unknown,
): ActiveTeamPreference | null => {
  const result = LegacyPreferenceSchema.safeParse(raw);
  if (!result.success) return null;
  const { userId, teamId } = result.data;
  return { userId, teamId };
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
