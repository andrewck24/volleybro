import {
  parseActiveTeamPreferences,
  selectActiveTeamPreference,
  type ActiveTeamPreference,
  type ActiveTeamPreferences,
} from "@/lib/features/team/active-team-preference";

const ACTIVE_TEAM_PREFERENCE_KEY = "active-team-preference";

const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cachedPreferences: ActiveTeamPreferences | null = null;

const load = (): ActiveTeamPreferences | null => {
  try {
    const raw = localStorage.getItem(ACTIVE_TEAM_PREFERENCE_KEY);
    if (raw === cachedRaw) return cachedPreferences;
    cachedRaw = raw;
    cachedPreferences = null;
    if (raw === null) return null;

    try {
      cachedPreferences = parseActiveTeamPreferences(JSON.parse(raw));
    } catch {}

    if (!cachedPreferences) localStorage.removeItem(ACTIVE_TEAM_PREFERENCE_KEY);
    return cachedPreferences;
  } catch {
    return null;
  }
};

const update = (
  change: (current: ActiveTeamPreferences) => ActiveTeamPreferences,
) => {
  const current = load() ?? { teams: {} };
  const next = change(current);
  if (current === next) return;
  try {
    localStorage.setItem(ACTIVE_TEAM_PREFERENCE_KEY, JSON.stringify(next));
  } catch {
    return;
  }
  listeners.forEach((listener) => listener());
};

export const localStorageActiveTeamPreference = {
  load,
  save({ userId, teamId }: ActiveTeamPreference) {
    update((current) =>
      selectActiveTeamPreference(current, userId)?.teamId === teamId
        ? current
        : { ...current, teams: { ...current.teams, [userId]: teamId } },
    );
  },
  discard({ userId, teamId }: ActiveTeamPreference) {
    update((current) => {
      if (selectActiveTeamPreference(current, userId)?.teamId !== teamId)
        return current;
      const teams = { ...current.teams };
      delete teams[userId];
      return { ...current, teams };
    });
  },
  rememberAccount(userId: string) {
    update((current) =>
      userId === current.userId ? current : { ...current, userId },
    );
  },
  forgetAccount(userId: string | undefined) {
    update((current) =>
      current.userId && (userId === undefined || userId === current.userId)
        ? { teams: current.teams }
        : current,
    );
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
