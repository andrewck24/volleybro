import { OBJECT_ID_RE } from "@/shared/object-id";
import { z } from "zod";

const message = "Invalid ObjectId format";
const isObjectId = (v: string) => OBJECT_ID_RE.test(v);

export const objectId = z.string().refine(isObjectId, { message });

export const nullableObjectId = z
  .string()
  .nullable()
  .refine((v) => v === null || isObjectId(v), { message });

export const rallyPlayerId = z
  .string()
  .nullable()
  .refine((v) => !v || isObjectId(v), { message })
  .transform((v) => v || null);
