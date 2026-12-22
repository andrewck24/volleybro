import { decisionSearchIdentity, parseDecisionRecord } from "./decision-record";

const decision = {
  schemaVersion: 2 as const,
  id: "0001",
  title: "Keep workflow repository-owned",
  capabilities: ["platform/delivery-workflow"],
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

  it("accepts a Feature decision that names its replacement", () => {
    const superseded = { ...decision, supersededBy: "0045" };
    expect(parseDecisionRecord(superseded)).toEqual(superseded);
  });

  it("accepts a pull request of this repository as the replacement", () => {
    const superseded = {
      ...decision,
      supersededBy: "https://github.com/andrewck24/volleybro/pull/610",
    };
    expect(parseDecisionRecord(superseded)).toEqual(superseded);
  });

  it.each([
    { ...decision, supersededBy: "two-gate-workflow" },
    {
      ...decision,
      supersededBy: "https://github.com/another/repo/pull/610",
    },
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

it("accepts App decision identifiers", () => {
  const input = { ...decision, id: "APP-0001", supersededBy: "APP-0002" };
  expect(parseDecisionRecord(input)).toEqual(input);
});

it.each([
  "0045",
  "ADR-0045",
  "https://github.com/andrewck24/volleybro/pull/610",
])("rejects an App replacement outside its namespace (%s)", (supersededBy) => {
  expect(() =>
    parseDecisionRecord({ ...decision, id: "APP-0001", supersededBy }),
  ).toThrow(/supersededBy/);
});

it.each([
  ["0001", "ADR-0001", "adr-0001"],
  ["APP-0001", "APP-0001", "app-0001"],
])(
  "indexes %s by the label and anchor of its Feature card",
  (id, label, anchor) => {
    expect(decisionSearchIdentity({ ...decision, id })).toEqual({
      id: anchor,
      title: `${label} ${decision.title}`,
      url: `/features/platform/delivery-workflow#${anchor}`,
    });
  },
);
