import { createDerivableRally as rally } from "@test/support/fixtures/derivable-rally";
import {
  EntryType,
  Side,
  getPreviousRally,
  isHomeServingAtEntry,
} from "@/entities/game";

describe("set derivation", () => {
  const set = { options: { serve: "home" as const } };

  describe("getPreviousRally", () => {
    it("skips non-rally entries when looking back", () => {
      const entries = [
        rally(true, 1, 0),
        { type: EntryType.SUBSTITUTION, team: Side.HOME },
      ];
      expect(getPreviousRally(entries, 2)?.home.score).toBe(1);
    });

    it("skips a stored rally without a winner when looking back", () => {
      const { win: _win, ...unreadable } = rally(true, 2, 0);
      const entries = [rally(true, 1, 0), unreadable];
      expect(getPreviousRally(entries, 2)?.home.score).toBe(1);
    });

    it("returns null before the first entry", () => {
      expect(getPreviousRally([rally(true, 1, 0)], 0)).toBeNull();
    });
  });

  describe("isHomeServingAtEntry", () => {
    it("falls back to the set's serve option with no rally yet", () => {
      expect(isHomeServingAtEntry({ ...set, entries: [] }, 0)).toBe(true);
      expect(
        isHomeServingAtEntry({ options: { serve: "away" }, entries: [] }, 0),
      ).toBe(false);
    });

    it("gives serve to whoever won the previous rally", () => {
      const entries = [rally(false, 0, 1)];
      expect(isHomeServingAtEntry({ ...set, entries }, 1)).toBe(false);
      expect(
        isHomeServingAtEntry(
          { options: { serve: "away" }, entries: [rally(true, 1, 0)] },
          1,
        ),
      ).toBe(true);
    });
  });
});
