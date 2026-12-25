import { decisionSearchIdentity, parseDecisionRecord } from "./decision-record";

const decision = {
  schemaVersion: 2 as const,
  id: "APP-0001",
  title: "Keep workflow repository-owned",
  capabilities: ["platform/design-system"],
  context: "Manual delivery must remain possible.",
  decision: "Use a repository-owned workflow contract.",
  alternatives: [
    {
      option: "Make the runtime own delivery policy",
      reason: "It would couple durable knowledge to orchestration.",
    },
  ],
  consequences: ["Manual and orchestrated Apply share one contract."],
  revisitTriggers: ["A repository cannot express its delivery policy."],
};

describe("parseDecisionRecord", () => {
  it("accepts a complete schema-compatible record", () => {
    expect(parseDecisionRecord(decision)).toEqual(decision);
  });

  it("accepts a decision that names its replacement", () => {
    const superseded = { ...decision, supersededBy: "APP-0002" };
    expect(parseDecisionRecord(superseded)).toEqual(superseded);
  });

  it.each([
    { ...decision, supersededBy: "two-gate-workflow" },
    { ...decision, supersededBy: "0045" },
    {
      ...decision,
      supersededBy: "https://github.com/andrewck24/volleybro/pull/610",
    },
    { ...decision, id: "0001" },
    { ...decision, id: "decision-1" },
    { ...decision, schemaVersion: 3 },
    {
      ...decision,
      capabilities: ["platform/delivery", "platform/delivery"],
    },
    { ...decision, capabilities: ["platform"] },
    { ...decision, context: "" },
    { ...decision, claimedBy: "worker-1" },
    { ...decision, alternatives: [{ option: "Incomplete" }] },
  ])("rejects schema-incompatible input", (record) => {
    expect(() => parseDecisionRecord(record)).toThrow(
      "Invalid decision record",
    );
  });

  it("names a key the definition does not hold", () => {
    expect(() =>
      parseDecisionRecord({ ...decision, $schema: "../schema.json" }),
    ).toThrow(/\$schema/);
  });

  it("names the path of the field that fails", () => {
    expect(() =>
      parseDecisionRecord({ ...decision, capabilities: ["platform"] }),
    ).toThrow(/capabilities\.0/);
  });
});

it("indexes a decision by the id and anchor of its Feature card", () => {
  expect(decisionSearchIdentity(decision)).toEqual({
    id: "app-0001",
    title: `APP-0001 ${decision.title}`,
    url: "/features/platform/design-system#app-0001",
  });
});
