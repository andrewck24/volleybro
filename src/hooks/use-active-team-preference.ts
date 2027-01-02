import { localStorageActiveTeamPreference as storage } from "@/lib/features/team/active-team-preference-storage";
import { useSyncExternalStore } from "react";

export const useActiveTeamAccountHint = () =>
  useSyncExternalStore(
    storage.subscribe,
    storage.loadAccountHint,
    () => undefined,
  );

export const useActiveTeamSignInMarker = () =>
  useSyncExternalStore(storage.subscribe, storage.readSignInMarker, () => null);

export const useActiveTeamPreference = (userId?: string) => {
  const accountHint = useActiveTeamAccountHint();
  const owner = userId ?? accountHint;
  const teamId = useSyncExternalStore(
    storage.subscribe,
    () => (owner === undefined ? undefined : storage.loadTeam(owner)),
    () => undefined,
  );
  return {
    preference: owner && teamId ? { userId: owner, teamId } : null,
    save: storage.save,
    discard: storage.discard,
  };
};
