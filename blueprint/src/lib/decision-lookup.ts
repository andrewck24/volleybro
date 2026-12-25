import type { DecisionRecord } from "@/lib/decision-record";

function compareDecisions(a: DecisionRecord, b: DecisionRecord): number {
  return a.id.localeCompare(b.id);
}

export function allDecisionsFrom(records: DecisionRecord[]): DecisionRecord[] {
  return [...records].sort(compareDecisions);
}

export function decisionsForFrom(
  records: DecisionRecord[],
  capability: string,
): DecisionRecord[] {
  return records
    .filter((record) => record.capabilities.includes(capability))
    .sort(compareDecisions);
}
