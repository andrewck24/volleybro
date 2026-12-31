import { overviewAddress, recordingAddress } from "@/lib/match-address";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

const GUARD = "__volleyBackGuard";
const TRAVERSAL_TIMEOUT_MS = 3000;

let waiting: (() => void)[] | undefined;
let releaseHeldEntry: (() => void) | undefined;

const afterTraversal = (run: () => void) => {
  if (waiting) waiting.push(run);
  else run();
};

const isOnGuardEntry = () => window.history.state?.[GUARD] === true;

const forgetGuardEntry = () => {
  if (isOnGuardEntry())
    window.history.replaceState(
      { ...window.history.state, [GUARD]: false },
      "",
    );
};

const goBack = (then: (hasArrived: boolean) => void) => {
  const settle = (hasArrived: boolean) => {
    window.removeEventListener("popstate", handlePop);
    clearTimeout(timeout);
    const queued = waiting!;
    waiting = undefined;
    if (!hasArrived) forgetGuardEntry();
    then(hasArrived);
    queued.forEach(afterTraversal);
  };
  const handlePop = () => settle(true);
  waiting = [];
  window.addEventListener("popstate", handlePop);
  const timeout = setTimeout(() => settle(false), TRAVERSAL_TIMEOUT_MS);
  window.history.back();
};

const dropGuardEntry = (then: () => void) =>
  afterTraversal(() => (isOnGuardEntry() ? goBack(then) : then()));

export const holdBackEntry = (onBack: () => boolean) => {
  let isReleased = false;
  let isListening = false;
  const arm = () => {
    if (!isOnGuardEntry()) window.history.pushState({ [GUARD]: true }, "");
  };
  const handlePop = () => {
    if (onBack()) arm();
  };
  const release = () => {
    if (isReleased) return;
    isReleased = true;
    if (releaseHeldEntry === release) releaseHeldEntry = undefined;
    if (!isListening) return;
    window.removeEventListener("popstate", handlePop);
    dropGuardEntry(() => {});
  };
  releaseHeldEntry = release;
  afterTraversal(() => {
    if (isReleased) return;
    arm();
    window.addEventListener("popstate", handlePop);
    isListening = true;
  });
  return release;
};

const leaveFor = (navigate: () => void) => {
  releaseHeldEntry?.();
  dropGuardEntry(navigate);
};

export const useDropAbandonedGuardEntry = () => {
  useEffect(() => {
    if (!releaseHeldEntry) dropGuardEntry(() => {});
  }, []);
};

const previousPath = () => {
  const { navigation } = window;
  const index = navigation?.currentEntry?.index ?? 0;
  const url = navigation?.entries()[index - 1]?.url;
  return url ? new URL(url).pathname : undefined;
};

export const useMatchNavigation = () => {
  const router = useRouter();

  return {
    openOverview: (gameId: string) =>
      leaveFor(() => {
        const overview = overviewAddress(gameId);
        if (window.location.pathname === overview) return;
        if (previousPath() !== overview) return router.push(overview);
        goBack((hasArrived) => {
          if (!hasArrived) router.push(overview);
        });
      }),
    openRecording: (gameId: string, setIndex: number) =>
      leaveFor(() => {
        const address = recordingAddress(gameId, setIndex);
        const isOnRecordingPage = window.location.pathname.startsWith(
          `${overviewAddress(gameId)}/sets/`,
        );
        if (isOnRecordingPage) router.replace(address);
        else router.push(address);
      }),
  };
};
