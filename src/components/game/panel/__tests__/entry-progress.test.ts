import { getEntryProgress } from "@/components/game/panel/entry-progress";
import type { ReduxEntryDraft } from "@/lib/features/game/types";

const baseDraft: ReduxEntryDraft = {
  id: "",
  seq: 0,
  player: null,
  loser: null,
  choice: null,
  cause: null,
};
const selected = { ...baseDraft, player: { id: "p1", row: "back" as const } };

describe("getEntryProgress", () => {
  it("keeps the active step on player when the player step has no selection", () => {
    expect(getEntryProgress(baseDraft, { panel: "home" })).toMatchObject({
      activeStep: 0,
      reachableSteps: [0],
      steps: { length: 3 },
      submittable: false,
    });
  });

  it("advances to our step once a player is selected", () => {
    expect(getEntryProgress(selected, { panel: "home" })).toMatchObject({
      activeStep: 1,
      reachableSteps: [0, 1],
      submittable: false,
    });
  });

  it.each<[string, Partial<ReduxEntryDraft>]>([
    [
      "a point of ours",
      {
        choice: "serve-point",
        cause: { side: "away", action: "reception-fault" },
      },
    ],
    [
      "a fault of ours beside the opponent's point",
      {
        choice: "block-fault",
        cause: { side: "away", action: "attack-point" },
      },
    ],
    [
      "a fault of ours alone",
      {
        choice: "serve-fault",
        cause: { side: "home", action: "serve-fault" },
      },
    ],
  ])("keeps %s on the full three steps", (_name, chosen) => {
    expect(
      getEntryProgress({ ...selected, ...chosen }, { panel: "away" }),
    ).toMatchObject({
      activeStep: 2,
      reachableSteps: [0, 1, 2],
      steps: { length: 3 },
      submittable: true,
    });
  });

  it.each<[string, Partial<ReduxEntryDraft>]>([
    [
      "an opponent's fault",
      { loser: "away", cause: { side: "away", action: "block-fault" } },
    ],
    [
      "a rotation fault of ours",
      { loser: "home", cause: { side: "home", action: "rotation-fault" } },
    ],
  ])("collapses %s to two steps", (_name, chosen) => {
    expect(
      getEntryProgress({ ...baseDraft, ...chosen }, { panel: "away" }),
    ).toMatchObject({
      activeStep: 1,
      reachableSteps: [0, 1],
      steps: { length: 2 },
      submittable: true,
    });
  });
});
