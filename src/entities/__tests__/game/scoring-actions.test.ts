import { scoringMovesAtZone } from "@/entities/game";

describe("scoringMovesAtZone", () => {
  const frontRow = [2, 3, 4, 5, 6, 7, 8];
  const backRow = [0, 1, 4, 5, 6, 7, 8];

  it.each([
    [1, backRow],
    [2, frontRow],
    [3, frontRow],
    [4, frontRow],
    [5, backRow],
    [6, backRow],
  ])("offers the moves of the row that zone %i is in", (zone, expected) => {
    expect(scoringMovesAtZone(zone).map((move) => move.num)).toEqual(expected);
  });
});
