import { useAccountId } from "@/hooks/use-data";
import { localStorageCausePreselection as storage } from "@/lib/features/game/cause-preselection-storage";
import { useSyncExternalStore } from "react";

export const useCausePreselection = () => {
  const userId = useAccountId();
  const isOn = useSyncExternalStore(
    storage.subscribe,
    () => userId !== undefined && storage.load(userId),
    () => false,
  );
  return {
    isOn,
    isAccountKnown: userId !== undefined,
    save: (isNextOn: boolean) =>
      userId !== undefined && storage.save(userId, isNextOn),
  };
};
