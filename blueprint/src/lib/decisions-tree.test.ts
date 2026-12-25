import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { parseDecisionRecord } from "./decision-record";

const CONTENT = path.join(__dirname, "..", "..", "content");
const DECISIONS = path.join(CONTENT, "decisions");
const FEATURES = path.join(CONTENT, "features");

function decisionFiles() {
  return readdirSync(DECISIONS)
    .filter((name) => name.endsWith(".json"))
    .sort();
}

describe("the decision record tree", () => {
  it("holds records", () => {
    expect(existsSync(DECISIONS)).toBe(true);
    expect(decisionFiles().length).toBeGreaterThan(0);
  });

  it("parses every record, naming the file that fails", () => {
    for (const name of decisionFiles()) {
      const raw = JSON.parse(readFileSync(path.join(DECISIONS, name), "utf8"));
      expect(() => {
        try {
          parseDecisionRecord(raw);
        } catch (error) {
          throw new Error(`${name}: ${(error as Error).message}`);
        }
      }).not.toThrow();
    }
  });

  it("uses each decision id exactly once and prefixes its filename with it", () => {
    const ids = decisionFiles().map((name) => {
      const { id } = parseDecisionRecord(
        JSON.parse(readFileSync(path.join(DECISIONS, name), "utf8")),
      );
      expect(name.startsWith(`${id}-`)).toBe(true);
      return id;
    });
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("names only capabilities whose page renders the timeline", () => {
    for (const name of decisionFiles()) {
      const record = parseDecisionRecord(
        JSON.parse(readFileSync(path.join(DECISIONS, name), "utf8")),
      );
      for (const capability of record.capabilities) {
        const page = path.join(FEATURES, capability, "index.mdx");
        expect(existsSync(page)).toBe(true);
        expect(`${capability}: ${readFileSync(page, "utf8")}`).toContain(
          "<DecisionTimeline />",
        );
      }
    }
  });

  it("leaves no per-capability copy behind", () => {
    const stack = [FEATURES];
    while (stack.length > 0) {
      const dir = stack.pop() as string;
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        expect(entry.name).not.toBe("decisions");
        stack.push(path.join(dir, entry.name));
      }
    }
  });
});

describe("the decision record format", () => {
  const minimal = {
    schemaVersion: 2,
    id: "APP-0001",
    title: "Content is flat",
    capabilities: ["platform/design-system"],
    decision: "Only layers above content cast a shadow.",
  };

  it("accepts a record that is only a title, a capability and a decision", () => {
    expect(parseDecisionRecord(minimal)).toEqual(minimal);
  });

  it("rejects a record the format does not allow", () => {
    expect(() => parseDecisionRecord({ ...minimal, consequences: [] })).toThrow(
      "Invalid decision record",
    );
  });
});
