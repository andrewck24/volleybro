import { useBackConfirmation } from "@/hooks/use-back-confirmation";
import { useMatchNavigation } from "@/hooks/use-match-navigation";
import { act, renderHook, waitFor } from "@testing-library/react";

const { push, replace, visits } = vi.hoisted(() => {
  const visits: { from: string; isOnGuardEntry: boolean }[] = [];
  const record = () => {
    visits.push({
      from: window.location.pathname,
      isOnGuardEntry: window.history.state?.__volleyBackGuard === true,
    });
  };
  return { push: vi.fn(record), replace: vi.fn(record), visits };
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
}));

const OVERVIEW = "/game/game-1";
const RECORDING = "/game/game-1/sets/0/entry";

const openHistory = (...paths: string[]) =>
  paths.forEach((path) => window.history.pushState({ path }, "", path));

const stubPreviousEntries = () => {
  const visited: string[] = [];
  return (...paths: string[]) => {
    visited.push(...paths);
    openHistory(...paths);
    vi.stubGlobal("navigation", {
      get currentEntry() {
        const isOnGuardEntry = window.history.state?.__volleyBackGuard === true;
        const index = visited.lastIndexOf(window.location.pathname);
        return { index: isOnGuardEntry ? index + 1 : index };
      },
      entries: () =>
        [...visited, visited.at(-1)!].map((path) => ({
          url: new URL(path, window.location.origin).href,
        })),
    });
  };
};

const settle = () =>
  waitFor(() => expect(window.history.state?.__volleyBackGuard).not.toBe(true));

beforeEach(async () => {
  await settle();
  vi.clearAllMocks();
  visits.length = 0;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const navigation = () => renderHook(() => useMatchNavigation()).result.current;

describe("opening the overview", () => {
  it("adds the overview where the browser cannot tell the previous page", () => {
    openHistory(OVERVIEW, RECORDING);

    navigation().openOverview("game-1");

    expect(push.mock.calls).toEqual([[OVERVIEW]]);
  });

  it("returns to the overview the recorder came from", async () => {
    stubPreviousEntries()("/home", OVERVIEW, RECORDING);

    navigation().openOverview("game-1");

    await waitFor(() => expect(window.location.pathname).toBe(OVERVIEW));
    expect(push).not.toHaveBeenCalled();
  });

  it("adds the overview when another page came before", () => {
    stubPreviousEntries()("/home", RECORDING);
    const back = vi.spyOn(window.history, "back");

    navigation().openOverview("game-1");

    expect(push.mock.calls).toEqual([[OVERVIEW]]);
    expect(back).not.toHaveBeenCalled();
  });

  it("goes back only once for two presses", async () => {
    stubPreviousEntries()(OVERVIEW, RECORDING);
    const back = vi.spyOn(window.history, "back");
    const { openOverview } = navigation();

    openOverview("game-1");
    openOverview("game-1");

    expect(back).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(window.location.pathname).toBe(OVERVIEW));
    expect(push).not.toHaveBeenCalled();
  });

  it("adds the overview when going back never arrives", () => {
    stubPreviousEntries()(OVERVIEW, RECORDING);
    vi.spyOn(window.history, "back").mockImplementation(() => {});
    vi.useFakeTimers();

    navigation().openOverview("game-1");
    vi.runOnlyPendingTimers();

    expect(push.mock.calls).toEqual([[OVERVIEW]]);
  });
});

describe("opening a recording page", () => {
  it.each([
    ["adds it from the overview", OVERVIEW, push],
    ["replaces the previous set of the same match", RECORDING, replace],
    ["adds it from another match", "/game/game-2/sets/0/entry", push],
  ])("%s", (_, from, expected) => {
    openHistory(from);

    navigation().openRecording("game-1", 1);

    expect(expected.mock.calls).toEqual([["/game/game-1/sets/1/entry"]]);
    expect(push.mock.calls.length + replace.mock.calls.length).toBe(1);
  });
});

describe("while Back is guarded", () => {
  const guard = () =>
    renderHook(() => useBackConfirmation(true, () => {})).result;

  it("removes the guard entry first, without asking about leaving", async () => {
    openHistory(OVERVIEW);
    const guarded = guard();
    const { openRecording } = navigation();

    act(() => openRecording("game-1", 0));

    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(visits).toEqual([{ from: OVERVIEW, isOnGuardEntry: false }]);
    expect(guarded.current.confirming).toBe(false);
  });

  it("looks for the previous overview once the guard entry is gone", async () => {
    stubPreviousEntries()("/home", OVERVIEW, RECORDING);
    guard();
    const { openOverview } = navigation();

    act(() => openOverview("game-1"));

    await waitFor(() => expect(window.location.pathname).toBe(OVERVIEW));
    expect(push).not.toHaveBeenCalled();
  });

  it("navigates once when removing the entry never arrives", () => {
    openHistory(OVERVIEW);
    guard();
    vi.spyOn(window.history, "back").mockImplementation(() => {});
    const { openRecording } = navigation();
    vi.useFakeTimers();

    act(() => openRecording("game-1", 0));
    expect(push).not.toHaveBeenCalled();

    act(() => vi.runOnlyPendingTimers());
    act(() => window.dispatchEvent(new PopStateEvent("popstate")));

    expect(push).toHaveBeenCalledTimes(1);
    window.history.replaceState(null, "");
  });
});

describe("a guard entry left over from before a reload", () => {
  const reloadOnGuardEntry = () => {
    openHistory("/home", OVERVIEW);
    window.history.pushState({ __volleyBackGuard: true }, "");
  };

  it("is removed, so one Back leaves", async () => {
    reloadOnGuardEntry();

    navigation();
    await settle();
    window.history.back();

    await waitFor(() => expect(window.location.pathname).toBe("/home"));
  });

  it("is kept while a guard holds it", () => {
    reloadOnGuardEntry();
    const back = vi.spyOn(window.history, "back");

    renderHook(() => {
      useBackConfirmation(true, () => {});
      useMatchNavigation();
    });

    expect(back).not.toHaveBeenCalled();
    back.mockImplementation(() => {});
    window.history.replaceState(null, "");
  });
});
