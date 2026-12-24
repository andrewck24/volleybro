const SIGN_OUT_PAUSE_KEY = "pending-writes:sign-out";
const WRITE_REQUEST_LOCK = "pending-writes:request";
const PAUSE_LEASE_MS = 60_000;

type Pause = { id: string; until: number };

function readPause(): Pause | undefined {
  try {
    const raw = localStorage.getItem(SIGN_OUT_PAUSE_KEY);
    if (!raw) return;
    const pause = JSON.parse(raw) as Pause;
    if (pause.until > Date.now()) return pause;
  } catch {}
}

export function isPausedForSignOut(id?: string) {
  const pause = readPause();
  return pause !== undefined && pause.id !== id;
}

export function pauseOtherSenders() {
  const id = crypto.randomUUID();
  function renew() {
    if (isPausedForSignOut(id)) return;
    try {
      localStorage.setItem(
        SIGN_OUT_PAUSE_KEY,
        JSON.stringify({ id, until: Date.now() + PAUSE_LEASE_MS }),
      );
    } catch {}
  }
  renew();
  const timer = setInterval(renew, PAUSE_LEASE_MS / 3);
  function release() {
    clearInterval(timer);
    window.removeEventListener("pagehide", release);
    if (readPause()?.id !== id) return;
    try {
      localStorage.removeItem(SIGN_OUT_PAUSE_KEY);
    } catch {}
  }
  window.addEventListener("pagehide", release);
  return { id, release };
}

export function watchSignOutPause(onChange: (isPaused: boolean) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wasPaused = false;
  function check() {
    clearTimeout(timer);
    const pause = readPause();
    const isPaused = pause !== undefined;
    if (wasPaused !== isPaused) onChange(isPaused);
    wasPaused = isPaused;
    if (pause) timer = setTimeout(check, pause.until - Date.now());
  }
  function onStorage(event: StorageEvent) {
    if (event.key === SIGN_OUT_PAUSE_KEY || event.key === null) check();
  }
  window.addEventListener("storage", onStorage);
  check();
  return () => {
    clearTimeout(timer);
    window.removeEventListener("storage", onStorage);
  };
}

export function holdWriteRequest<T>(send: () => Promise<T>): Promise<T> {
  return (
    navigator.locks?.request(WRITE_REQUEST_LOCK, { mode: "shared" }, send) ??
    send()
  );
}

export function waitForOtherWriteRequests(signal: AbortSignal) {
  return navigator.locks?.request(WRITE_REQUEST_LOCK, { signal }, () => {});
}
