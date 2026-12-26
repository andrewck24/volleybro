import { selectActiveTeamPreference } from "@/lib/features/team/active-team-preference";
import { localStorageActiveTeamPreference as storage } from "@/lib/features/team/active-team-preference-storage";
import { useSyncExternalStore } from "react";

export const useActiveTeamPreference = (userId?: string) => ({
  preference: selectActiveTeamPreference(
    useSyncExternalStore(storage.subscribe, storage.load, () => null),
    userId,
  ),
  save: storage.save,
});
