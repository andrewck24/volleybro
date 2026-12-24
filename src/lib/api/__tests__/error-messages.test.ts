import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import * as errors from "@/entities/errors";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";

const isReasonEnum = (value: unknown): value is Record<string, string> =>
  typeof value === "object" &&
  value !== null &&
  Object.values(value).every((member) => typeof member === "string");

const allReasons = Object.values(errors)
  .filter(isReasonEnum)
  .flatMap((reasonEnum) => Object.values(reasonEnum));

const absorbedReasons = [
  errors.AuthReason.SESSION_REQUIRED,
  errors.AuthReason.INVALID_SESSION,
  errors.AuthReason.USER_NOT_FOUND,
  errors.CommonReason.UNHANDLED_ERROR,
] as const;

describe("error-messages catalogue", () => {
  it("derives its reasons from the errors module rather than a written list", () => {
    expect(allReasons).toContain(errors.PlayerReason.INVALID_EMAIL);
    expect(allReasons.length).toBeGreaterThanOrEqual(24);
  });

  it("covers every reason with either a catalogue entry or an absorption", () => {
    const uncovered = allReasons.filter(
      (reason) =>
        !(reason in ERROR_MESSAGES) &&
        !(absorbedReasons as readonly string[]).includes(reason),
    );
    expect(uncovered).toEqual([]);
  });

  it("has no overlap between absorbedReasons and catalogue entries", () => {
    const overlap = absorbedReasons.filter(
      (reason) => reason in ERROR_MESSAGES,
    );
    expect(overlap).toEqual([]);
  });
});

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
