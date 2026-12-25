import { allDecisionsFrom, decisionsForFrom } from "./decision-lookup";
import type { DecisionRecord } from "./decision-record";

function record(id: string, capabilities: string[]): DecisionRecord {
  return {
    schemaVersion: 2,
    id,
    title: `Title ${id}`,
    capabilities,
    decision: `Decision ${id}`,
  };
}

describe("decision lookup", () => {
  const records = [
    record("APP-0010", ["team-management/roles"]),
    record("APP-0002", ["team-management/roles/detail"]),
    record("APP-0001", ["team-management/roles", "game-recording/statistics"]),
  ];

  it("returns every record sorted by decision number without reordering its source", () => {
    expect(allDecisionsFrom(records).map(({ id }) => id)).toEqual([
      "APP-0001",
      "APP-0002",
      "APP-0010",
    ]);
    expect(records.map(({ id }) => id)).toEqual([
      "APP-0010",
      "APP-0002",
      "APP-0001",
    ]);
  });

  it("matches capabilities exactly and sorts matching decisions", () => {
    expect(
      decisionsForFrom(records, "team-management/roles").map(({ id }) => id),
    ).toEqual(["APP-0001", "APP-0010"]);
    expect(
      decisionsForFrom(records, "team-management/roles/detail").map(
        ({ id }) => id,
      ),
    ).toEqual(["APP-0002"]);
    expect(decisionsForFrom(records, "missing")).toEqual([]);
  });
});
