import { useMatchNavigation } from "@/hooks/use-match-navigation";
import { renderHook } from "@testing-library/react";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => push.mockClear());

describe("useMatchNavigation", () => {
  it("opens the overview of a match", () => {
    const { result } = renderHook(() => useMatchNavigation());
    result.current.openOverview("game-1");
    expect(push.mock.calls).toEqual([["/game/game-1"]]);
  });

  it("opens the recording page of a set", () => {
    const { result } = renderHook(() => useMatchNavigation());
    result.current.openRecording("game-1", 2);
    expect(push.mock.calls).toEqual([["/game/game-1/sets/2/entry"]]);
  });
});
