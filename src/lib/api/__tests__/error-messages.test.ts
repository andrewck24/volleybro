import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";

describe("the catalogue is the only source", () => {
  const sourceFiles = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(full);
      return /\.tsx?$/.test(entry.name) ? [full] : [];
    });

  it("holds every catalogue string in one file", () => {
    const catalogue = join("src", "lib", "api", "error-messages.ts");
    const strings = Object.values(ERROR_MESSAGES).flatMap(
      ({ title, description }) => [title, description],
    );

    const copies = sourceFiles("src")
      .filter(
        (file) =>
          file !== catalogue && !/__tests__|stories|test-utils/.test(file),
      )
      .flatMap((file) => {
        const content = readFileSync(file, "utf8");
        return strings
          .filter((string) => content.includes(`"${string}"`))
          .map((string) => `${file}: ${string}`);
      });

    expect(copies).toEqual([]);
  });
});
