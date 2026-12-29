import { EntryType, type PointAction } from "@/entities/game";
import { getTeamsStats } from "@/lib/features/game/helpers";
import type { GameView } from "@/lib/features/game/types";

describe("getTeamsStats", () => {
  const point = (action: PointAction) => ({
    type: EntryType.RALLY,
    home: { action, gamePlayerId: "p1" },
  });

  const opponentFault = {
    type: EntryType.RALLY,
    away: { action: "serve-fault" },
  };

  const mockGame = {
    sets: [
      {
        options: { serve: "home" },
        entries: [point("attack-point"), opponentFault],
      },
      {
        options: { serve: "home" },
        entries: [point("block-point"), opponentFault, point("serve-point")],
      },
    ],
  } as unknown as Pick<GameView, "sets">;

  it("gives one set's totals", () => {
    const stats = getTeamsStats(mockGame, 0);

    expect(stats.home.actions["attack-point"]).toBe(1);
    expect(stats.home.actions["block-point"]).toBe(0);
    expect(stats.away.unrecordedFault).toBe(1);
  });

  it("sums every set's totals for the whole-match view", () => {
    const stats = getTeamsStats(mockGame, -1);

    expect(stats.home.actions).toMatchObject({
      "attack-point": 1,
      "block-point": 1,
      "serve-point": 1,
    });
    expect(stats.home.opponentError).toBe(2);
    expect(stats.away.opponentError).toBe(0);
    expect(stats.away.unrecordedFault).toBe(3);
  });

  it("returns zeroed totals when there are no sets yet", () => {
    const stats = getTeamsStats({ sets: [] }, -1);

    expect(stats.home.actions["attack-point"]).toBe(0);
    expect(stats.away.opponentError).toBe(0);
  });
});
