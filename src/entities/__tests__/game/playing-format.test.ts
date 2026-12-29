import { CommonReason, GameReason } from "@/entities/errors";
import {
  assertSetCanBeAdded,
  assertSetCountAllowed,
  newSetTargetScore,
} from "@/entities/game";

describe("set derivation", () => {
  describe("newSetTargetScore", () => {
    const bestOf = (setCount: number) => ({
      setCount,
      targetScore: 21,
      decidingSetPoints: 15,
    });

    it.each([
      ["the match default before the last set", 5, 3, 21],
      ["the deciding-set target for the last set", 5, 4, 15],
      ["the match default for a single set", 1, 0, 21],
      ["the match default beyond the set count", 3, 3, 21],
    ])("uses %s", (_label, setCount, setIndex, target) => {
      expect(newSetTargetScore(bestOf(setCount), setIndex)).toBe(target);
    });

    it("uses 25 for a match that stores no default", () => {
      expect(newSetTargetScore({ setCount: 3, decidingSetPoints: 15 }, 0)).toBe(
        25,
      );
    });
  });

  describe("assertSetCanBeAdded", () => {
    it("allows a set right after the last one", () => {
      expect(() => assertSetCanBeAdded({ sets: [1, 2] }, 2)).not.toThrow();
    });

    it.each([
      ["a set after a gap", 3],
      ["a set where one exists", 1],
    ])("refuses %s", (_label, setIndex) => {
      expect(() => assertSetCanBeAdded({ sets: [1, 2] }, setIndex)).toThrow(
        expect.objectContaining({ reason: CommonReason.INVALID_INPUT }),
      );
    });
  });

  describe("assertSetCountAllowed", () => {
    it("allows as many sets as have started", () => {
      expect(() => assertSetCountAllowed(3, 3)).not.toThrow();
    });

    it("refuses fewer sets than have started", () => {
      expect(() => assertSetCountAllowed(1, 2)).toThrow(
        expect.objectContaining({
          reason: GameReason.SET_COUNT_BELOW_STARTED,
          message: "More sets have started than the format allows",
        }),
      );
    });
  });
});
