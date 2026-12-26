import { ValidationError, CommonReason } from "@/entities/errors";
import { OBJECT_ID_RE } from "@/shared/object-id";

export function assertObjectId(id: string, param = "id"): void {
  if (!OBJECT_ID_RE.test(id)) {
    throw new ValidationError(
      CommonReason.INVALID_INPUT,
      `Invalid ${param} format`,
    );
  }
}
