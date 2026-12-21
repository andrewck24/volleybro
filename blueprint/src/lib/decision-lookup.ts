import { decisionLabel, type DecisionRecord } from "@/lib/decision-record";

function compareDecisions(a: DecisionRecord, b: DecisionRecord): number {
  const familyOrder =
    Number(a.id.startsWith("APP-")) - Number(b.id.startsWith("APP-"));
  return familyOrder || decisionLabel(a.id).localeCompare(decisionLabel(b.id));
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

export function decisionsByIdFrom(
  records: DecisionRecord[],
  ids: string[],
): DecisionRecord[] {
  const byId = new Map(
    records.map((record) => [decisionLabel(record.id), record]),
  );
  return ids.flatMap((id) => {
    const record = byId.get(decisionLabel(id));
    return record ? [record] : [];
  });
}
