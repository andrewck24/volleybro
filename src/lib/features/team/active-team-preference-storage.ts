import {
  parseLegacyActiveTeamPreference,
  type ActiveTeamPreference,
} from "@/lib/features/team/active-team-preference";

const LEGACY_KEY = "active-team-preference";
const ACCOUNT_HINT_KEY = "active-team-account";
const SIGN_IN_MARKER_KEY = "active-team-sign-in";
const LEGACY_MARKER_PREFIX = "legacy-";
const PREFERENCE_LOCK = "active-team-preferences";
const SIGN_IN_MARKER_PATTERN =
  /^(?:legacy-)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

const teamKey = (userId: string) => `${LEGACY_KEY}:${userId}`;
const listeners = new Set<() => void>();
let canLoadAccountHint = true;

const notify = () => listeners.forEach((listener) => listener());

const handleStorage = ({ key }: StorageEvent) => {
  if (
    key === null ||
    key === SIGN_IN_MARKER_KEY ||
    key === ACCOUNT_HINT_KEY ||
    key === LEGACY_KEY ||
    key.startsWith(`${LEGACY_KEY}:`)
  ) {
    notify();
  }
};

const withPreferenceLock = <T>(operation: () => T) =>
  navigator.locks?.request(PREFERENCE_LOCK, operation) ?? operation();

const read = (key: string) => {
  try {
    return localStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
};

const write = (key: string, value: string) => {
  if (read(key) === value) return true;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

const remove = (key: string) => {
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
};

const readLegacy = () => {
  const raw = read(LEGACY_KEY);
  if (raw === undefined) return null;
  try {
    return parseLegacyActiveTeamPreference(JSON.parse(raw));
  } catch {
    return null;
  }
};

const migrateLegacy = () => {
  const legacy = readLegacy();
  if (legacy) {
    const key = teamKey(legacy.userId);
    if (read(key) === undefined && !write(key, legacy.teamId)) return false;
  }
  return remove(LEGACY_KEY);
};

const readSignInMarker = () => {
  try {
    const marker = localStorage.getItem(SIGN_IN_MARKER_KEY);
    return marker === null || SIGN_IN_MARKER_PATTERN.test(marker)
      ? marker
      : undefined;
  } catch {
    return undefined;
  }
};

const hintPrefix = (marker: string) => `${marker}:`;

const loadAccountHint = () => {
  const marker = readSignInMarker();
  if (!canLoadAccountHint || marker === undefined) return undefined;

  const hint = read(ACCOUNT_HINT_KEY);
  if (marker !== null && hint?.startsWith(hintPrefix(marker))) {
    return hint.slice(hintPrefix(marker).length);
  }
  return marker === null || marker.startsWith(LEGACY_MARKER_PREFIX)
    ? readLegacy()?.userId
    : undefined;
};

const loadTeam = (userId: string) => {
  const saved = read(teamKey(userId));
  if (saved !== undefined) return saved;
  const legacy = readLegacy();
  return legacy?.userId === userId ? legacy.teamId : undefined;
};

const saveTeam = ({ userId, teamId }: ActiveTeamPreference) => {
  const key = teamKey(userId);
  if (read(key) !== teamId && write(key, teamId)) notify();
};

export const localStorageActiveTeamPreference = {
  loadAccountHint,
  loadTeam,
  save(preference: ActiveTeamPreference) {
    return withPreferenceLock(() => saveTeam(preference));
  },
  saveDefault(preference: ActiveTeamPreference) {
    return withPreferenceLock(() => {
      if (loadTeam(preference.userId) === undefined) saveTeam(preference);
    });
  },
  discard({ userId, teamId }: ActiveTeamPreference) {
    return withPreferenceLock(() => {
      if (loadTeam(userId) !== teamId) return;
      if (readLegacy()?.userId === userId && !remove(LEGACY_KEY)) return;
      if (remove(teamKey(userId))) notify();
    });
  },
  readSignInMarker,
  startAccountLookup() {
    return withPreferenceLock(() => {
      const marker = readSignInMarker();
      if (marker !== null) return marker;
      const initialMarker = `${LEGACY_MARKER_PREFIX}${crypto.randomUUID()}`;
      return write(SIGN_IN_MARKER_KEY, initialMarker) ? initialMarker : null;
    });
  },
  setAccountHint(userId: string, startedWith: string | null | undefined) {
    return withPreferenceLock(() => {
      if (typeof startedWith !== "string" || readSignInMarker() !== startedWith)
        return;
      const hint = `${hintPrefix(startedWith)}${userId}`;
      if (canLoadAccountHint && read(ACCOUNT_HINT_KEY) === hint) {
        migrateLegacy();
        return;
      }

      canLoadAccountHint = write(ACCOUNT_HINT_KEY, hint);
      if (canLoadAccountHint) migrateLegacy();
      else remove(ACCOUNT_HINT_KEY);
      notify();
    });
  },
  clearAccountHint() {
    return withPreferenceLock(() => {
      canLoadAccountHint = write(SIGN_IN_MARKER_KEY, crypto.randomUUID());
      if (!canLoadAccountHint) remove(SIGN_IN_MARKER_KEY);
      remove(ACCOUNT_HINT_KEY);
      migrateLegacy();
      notify();
    });
  },
  subscribe(listener: () => void) {
    if (listeners.size === 0) window.addEventListener("storage", handleStorage);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0)
        window.removeEventListener("storage", handleStorage);
    };
  },
};
