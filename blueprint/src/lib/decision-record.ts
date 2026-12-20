import { z } from "zod";

z.config(z.locales.en());

const nonEmptyText = z.string().min(1);
const decisionId = z.string().regex(/^(?:APP-)?[0-9]{4}$/);
export function decisionLabel(id: string): string {
  return /^\d/.test(id) ? `ADR-${id}` : id;
}

export function decisionAnchor(id: string): string {
  return decisionLabel(id).toLowerCase();
}

const PULL_REQUEST_URL =
  /^https:\/\/github\.com\/andrewck24\/volleybro\/pull\/([1-9]\d*)$/u;

export function pullRequestNumber(value: string): string | undefined {
  return value.match(PULL_REQUEST_URL)?.[1];
}

const decisionRecordSchema = z
  .strictObject({
    schemaVersion: z.literal(2),
    id: decisionId,
    title: nonEmptyText,
    capabilities: z
      .array(z.string().regex(/^[a-z0-9-]+(?:\/[a-z0-9-]+)+$/))
      .min(1)
      .refine((items) => new Set(items).size === items.length, {
        message: "must not repeat a capability",
      }),
    decision: nonEmptyText,
    context: nonEmptyText.optional(),
    alternatives: z
      .array(z.strictObject({ option: nonEmptyText, reason: nonEmptyText }))
      .optional(),
    consequences: z.array(nonEmptyText).min(1).optional(),
    revisitTriggers: z.array(nonEmptyText).min(1).optional(),
    originChange: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
    supersededBy: z
      .union([decisionId, z.string().regex(PULL_REQUEST_URL)])
      .optional(),
  })
  .refine(
    ({ id, supersededBy }) =>
      !id.startsWith("APP-") ||
      !supersededBy ||
      supersededBy.startsWith("APP-"),
    { path: ["supersededBy"], message: "must be an App decision id" },
  );

export type DecisionRecord = z.infer<typeof decisionRecordSchema>;

export function decisionSearchIdentity(record: DecisionRecord) {
  const id = decisionAnchor(record.id);
  return {
    id,
    title: `${decisionLabel(record.id)} ${record.title}`,
    url: `/features/${record.capabilities[0]}#${id}`,
  };
}

export function parseDecisionRecord(value: unknown): DecisionRecord {
  const result = decisionRecordSchema.safeParse(value);
  if (result.success) return result.data;

  const id =
    typeof value === "object" && value !== null && "id" in value
      ? String(value.id)
      : "unknown";
  const issues = result.error.issues
    .map((issue) => `${issue.path.join(".") || "record"}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid decision record: ${id} — ${issues}`);
}
