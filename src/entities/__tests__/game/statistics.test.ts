import { createDerivableRally as rally } from "@test/support/fixtures/derivable-rally";
import { EntryType, MoveType, Side, deriveSetStats } from "@/entities/game";

describe("set derivation", () => {
  const set = { options: { serve: "home" as const } };

  describe("deriveSetStats", () => {
    it("starts both teams and every effort at zero before a rally", () => {
      const stats = deriveSetStats([], set);
      for (const side of [stats.home, stats.away]) {
        expect(side).toMatchObject({
          rotation: 0,
          substitution: 0,
          timeout: 0,
          challenge: 0,
        });
        for (const move of [
          MoveType.SERVING,
          MoveType.BLOCKING,
          MoveType.ATTACK,
          MoveType.RECEPTION,
          MoveType.DEFENSE,
          MoveType.SETTING,
          MoveType.UNFORCED,
        ]) {
          expect(side[move]).toEqual({ success: 0, error: 0 });
        }
      }
    });

    it("keeps unplayed efforts at zero for a player after a credited rally", () => {
      const stats = deriveSetStats([rally(true, 1, 0, "p1")], set);
      const played = stats.players.p1;
      expect(played).toBeDefined();
      for (const move of [
        MoveType.SERVING,
        MoveType.BLOCKING,
        MoveType.RECEPTION,
        MoveType.DEFENSE,
        MoveType.SETTING,
      ] as const) {
        expect(played?.[move]).toEqual({ success: 0, error: 0 });
      }
    });
    const legal = () =>
      deriveSetStats([rally(false, 0, 1, "p1"), rally(true, 1, 1, "p2")], set);

    it("counts team and player outcomes from the entries alone", () => {
      const stats = deriveSetStats(
        [rally(true, 1, 0, "p1"), rally(false, 1, 1, "p1")],
        set,
      );

      expect(stats.home[MoveType.ATTACK]).toEqual({ success: 1, error: 1 });
      expect(stats.away[MoveType.DEFENSE]).toEqual({ success: 1, error: 1 });
      expect(stats.players["p1"]![MoveType.ATTACK]).toEqual({
        success: 1,
        error: 1,
      });
    });

    it("leaves out a rally that names no player", () => {
      const stats = deriveSetStats([rally(true, 1, 0)], set);
      expect(Object.keys(stats.players)).toHaveLength(0);
      expect(stats.home[MoveType.ATTACK].success).toBe(1);
    });

    it("rotates only when the home team wins a rally it did not serve", () => {
      const stats = deriveSetStats(
        [rally(true, 1, 0), rally(false, 1, 1), rally(true, 2, 1)],
        set,
      );
      expect(stats.home.rotation).toBe(1);
    });

    it("keeps counting the rest when a rally names no move type", () => {
      const broken = rally(false, 0, 1, "p1");
      delete (broken.home as { type?: MoveType }).type;

      const stats = deriveSetStats([broken, rally(true, 1, 1, "p2")], set);

      expect(stats.home[MoveType.ATTACK]).toEqual({ success: 1, error: 0 });
      expect(stats.away[MoveType.DEFENSE]).toEqual({ success: 0, error: 1 });
      expect(Object.keys(stats.players)).toEqual(["p2"]);
      expect(stats.home.rotation).toBe(legal().home.rotation);
    });

    it("treats a move type outside the enum the same way", () => {
      const broken = rally(false, 0, 1, "p1", 99 as MoveType);

      const stats = deriveSetStats([broken, rally(true, 1, 1, "p2")], set);

      expect(stats.home[MoveType.ATTACK]).toEqual({ success: 1, error: 0 });
      expect(stats.away[MoveType.DEFENSE]).toEqual({ success: 0, error: 1 });
      expect(Object.keys(stats.players)).toEqual(["p2"]);
      expect(stats.home.rotation).toBe(legal().home.rotation);
    });

    it("reports allowances as used counts starting from zero", () => {
      const stats = deriveSetStats(
        [
          { type: EntryType.SUBSTITUTION, team: Side.HOME },
          { type: EntryType.SUBSTITUTION, team: Side.AWAY },
          { type: EntryType.TIMEOUT, team: Side.HOME },
        ],
        set,
      );

      expect(stats.home.substitution).toBe(1);
      expect(stats.away.substitution).toBe(1);
      expect(stats.home.timeout).toBe(1);
      expect(stats.away.timeout).toBe(0);
    });
  });
});
