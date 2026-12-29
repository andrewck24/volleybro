import { getEntryProgress } from "@/components/game/panel/entry-progress";
import type { ReduxEntryDraft } from "@/lib/features/game/types";

const baseDraft: ReduxEntryDraft = {
  id: "",
  seq: 0,
  player: null,
  choice: null,
  cause: null,
};
const selected = { ...baseDraft, player: { id: "p1", row: "back" as const } };

describe("getEntryProgress", () => {
  it("keeps the active step on player when the player step has no selection", () => {
    expect(getEntryProgress(baseDraft)).toMatchObject({
      activeStep: 0,
      reachableSteps: [0],
      steps: { length: 3 },
      submittable: false,
    });
  });

  it("advances to our step once a player is selected", () => {
    expect(getEntryProgress(selected)).toMatchObject({
      activeStep: 1,
      reachableSteps: [0, 1],
      submittable: false,
    });
  });

  it.each<[string, Partial<ReduxEntryDraft>]>([
    [
      "a point of ours",
      {
        choice: { side: "home", action: "serve-point" },
        cause: { side: "away", action: "reception-fault" },
      },
    ],
    [
      "a fault of ours beside the opponent's point",
      {
        choice: { side: "home", action: "block-fault" },
        cause: { side: "away", action: "attack-point" },
      },
    ],
    [
      "a fault of ours alone",
      {
        choice: { side: "home", action: "serve-fault" },
        cause: { side: "home", action: "serve-fault" },
      },
    ],
  ])("keeps %s on the full three steps", (_name, chosen) => {
    expect(getEntryProgress({ ...selected, ...chosen })).toMatchObject({
      activeStep: 2,
      reachableSteps: [0, 1, 2],
      steps: { length: 3 },
      submittable: true,
    });
  });

  it.each<[string, ReduxEntryDraft["choice"]]>([
    ["an opponent's fault", { side: "away", action: "block-fault" }],
    [
      "a stored rotation fault of ours",
      { side: "home", action: "rotation-fault" },
    ],
  ])("collapses %s to two steps", (_name, choice) => {
    expect(
      getEntryProgress({ ...baseDraft, choice, cause: choice }),
    ).toMatchObject({
      activeStep: 1,
      reachableSteps: [0, 1],
      steps: { length: 2 },
      submittable: true,
    });
  });
});
