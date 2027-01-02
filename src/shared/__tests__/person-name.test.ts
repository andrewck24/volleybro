import { personName } from "@/shared/person-name";

describe("person name", () => {
  it.each([
    ["", null],
    ["   ", null],
    ["  小明  ", "小明"],
    ["a".repeat(40), "a".repeat(40)],
    ["a".repeat(41), null],
  ])("normalizes and validates %j", (input, expected) => {
    expect(personName(input)).toBe(expected);
  });
});
