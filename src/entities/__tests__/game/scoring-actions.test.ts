import { scoringMovesAt } from "@/entities/game";

describe("scoringMovesAt", () => {
  it.each([
    ["front", [2, 3, 4, 5, 6, 7, 8]],
    ["back", [0, 1, 4, 5, 6, 7, 8]],
  ] as const)("offers the moves of the %s row", (row, expected) => {
    expect(scoringMovesAt(row).map((move) => move.num)).toEqual(expected);
  });
});
