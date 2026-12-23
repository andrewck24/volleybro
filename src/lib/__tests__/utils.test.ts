import { cn } from "@/lib/utils";

it("lets the last height class win between control and numeric spacing", () => {
  expect(cn("h-control", "h-9")).toBe("h-9");
  expect(cn("h-9", "h-control")).toBe("h-control");
});
