import { scoringActionsAt } from "@/entities/game";

describe("scoringActionsAt", () => {
  const eitherRow = [
    "attack-point",
    "attack-fault",
    "reception-fault",
    "defense-fault",
    "setting-fault",
  ];

  it.each([
    ["front", ["block-point", "block-fault", ...eitherRow]],
    ["back", ["serve-point", "serve-fault", ...eitherRow]],
  ] as const)("offers the actions of the %s row", (row, expected) => {
    expect(scoringActionsAt(row)).toEqual(expected);
  });
});
