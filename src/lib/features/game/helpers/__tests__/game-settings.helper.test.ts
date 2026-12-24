import { withKnownEntries } from "@/lib/features/game/helpers";
import type { GameView } from "@/lib/features/game/types";
import {
  createScoredGame,
  createScoredSet,
} from "@test/support/fixtures/scored-game";

describe("withKnownEntries", () => {
  it("leaves a finished set without a result while the server has not stored one", () => {
    const saved = createScoredGame(
      createScoredSet(25, 10, { win: null }),
    ) as unknown as GameView;

    expect(withKnownEntries(saved, saved).sets[0]!.result).toBeNull();
  });
});
