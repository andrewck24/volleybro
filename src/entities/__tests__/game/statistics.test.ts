import { EntryType, type Rally, deriveSetStats } from "@/entities/game";

const set = { options: { serve: "home" as const } };
const rally = (sides: Rally) => ({ type: EntryType.RALLY, ...sides });
const attack = (gamePlayerId: string) =>
  rally({
    home: { action: "attack-point", gamePlayerId },
    away: { action: "defense-fault" },
  });
const blocked = (gamePlayerId: string) =>
  rally({
    home: { action: "attack-fault", gamePlayerId },
    away: { action: "block-point" },
  });

describe("deriveSetStats", () => {
  it("starts both teams at zero before a rally", () => {
    const stats = deriveSetStats([], set);

    for (const side of [stats.home, stats.away])
      expect(side).toEqual({
        actions: {
          "serve-point": 0,
          "block-point": 0,
          "attack-point": 0,
          "serve-fault": 0,
          "block-fault": 0,
          "attack-fault": 0,
          "reception-fault": 0,
          "defense-fault": 0,
          "setting-fault": 0,
          "rotation-fault": 0,
          penalty: 0,
        },
        opponentError: 0,
        unrecordedFault: 0,
        rotation: 0,
        substitution: 0,
        timeout: 0,
        challenge: 0,
      });
    expect(stats.players).toEqual({});
  });

  it("counts each side's recorded actions, and ours per player", () => {
    const stats = deriveSetStats(
      [attack("p1"), blocked("p1"), attack("p2")],
      set,
    );

    expect(stats.home.actions).toMatchObject({
      "attack-point": 2,
      "attack-fault": 1,
    });
    expect(stats.away.actions).toMatchObject({
      "defense-fault": 2,
      "block-point": 1,
    });
    expect(stats.players.p1).toMatchObject({
      "attack-point": 1,
      "attack-fault": 1,
      "serve-point": 0,
    });
    expect(stats.players.p2).toMatchObject({ "attack-point": 1 });
    expect(stats.home.opponentError).toBe(0);
    expect(stats.home.unrecordedFault).toBe(0);
  });

  it("gives the winner an opponent error for a fault nobody forced", () => {
    const stats = deriveSetStats(
      [
        rally({ away: { action: "serve-fault" } }),
        rally({ away: { action: "penalty" } }),
        rally({ home: { action: "rotation-fault" } }),
        rally({ home: { action: "setting-fault", gamePlayerId: "p1" } }),
      ],
      set,
    );

    expect(stats.home.opponentError).toBe(2);
    expect(stats.away.opponentError).toBe(2);
    expect(stats.home.actions["rotation-fault"]).toBe(1);
    expect(Object.keys(stats.players)).toEqual(["p1"]);
  });

  it("counts a point whose fault was not recorded against the side that lost", () => {
    const stats = deriveSetStats(
      [
        rally({ home: { action: "serve-point", gamePlayerId: "p1" } }),
        rally({ away: { action: "attack-point" } }),
      ],
      set,
    );

    expect(stats.away.unrecordedFault).toBe(1);
    expect(stats.home.unrecordedFault).toBe(1);
    expect(stats.home.opponentError).toBe(0);
    expect(stats.away.opponentError).toBe(0);
  });

  it("rotates only when the home team wins a rally it did not serve", () => {
    const stats = deriveSetStats(
      [attack("p1"), blocked("p1"), attack("p1"), attack("p1")],
      set,
    );

    expect(stats.home.rotation).toBe(1);
  });

  it("reports allowances as used counts", () => {
    const stats = deriveSetStats(
      [
        { type: EntryType.SUBSTITUTION, team: "home" },
        { type: EntryType.SUBSTITUTION, team: "away" },
        { type: EntryType.TIMEOUT, team: "home" },
      ],
      set,
    );

    expect(stats.home).toMatchObject({ substitution: 1, timeout: 1 });
    expect(stats.away).toMatchObject({ substitution: 1, timeout: 0 });
  });
});
