import {
  resultDestination,
  type ResultChange,
  type ResultDestination,
  type ResultPage,
} from "@/lib/features/game/helpers";

type SetsChanged = Pick<ResultChange, "opened" | "ended">;

const OPENS: SetsChanged = { opened: [1], ended: [] };
const ENDS: SetsChanged = { opened: [], ended: [1] };
const STAYS: SetsChanged = { opened: [], ended: [] };
const ANOTHER_SET: SetsChanged = { opened: [0], ended: [2] };

describe("resultDestination", () => {
  it.each<[string, SetsChanged | null, ResultPage, ResultDestination]>([
    ["opens", OPENS, "overview", "recording"],
    ["opens", OPENS, "recording", "recording"],
    ["ends", ENDS, "overview", "stay"],
    ["ends", ENDS, "recording", "interval"],
    ["stays as it was", STAYS, "overview", "stay"],
    ["stays as it was", STAYS, "recording", "stay"],
    ["is not the one that changed", ANOTHER_SET, "overview", "stay"],
    ["is not the one that changed", ANOTHER_SET, "recording", "stay"],
    ["has no change of a result", null, "overview", "stay"],
    ["has no change of a result", null, "recording", "stay"],
  ])("when the set %s (%j) on the %s page: %s", (_name, change, page, to) => {
    expect(resultDestination(change, { setIndex: 1, page })).toBe(to);
  });
});
