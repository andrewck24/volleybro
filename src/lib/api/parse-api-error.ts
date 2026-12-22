import { type AppErrorCode } from "@/entities/errors";

export interface ApiError {
  code: AppErrorCode;
  reason: string;
  details?: (string | number)[][];
  current?: unknown;
  status: number;
}

export async function parseApiError(res: Response): Promise<ApiError> {
  const status = res.status;

  try {
    const body = await res.json();
    if (
      body &&
      typeof body.code === "string" &&
      typeof body.reason === "string"
    ) {
      return {
        code: body.code,
        reason: body.reason,
        details: body.details,
        current: body.current,
        status,
      };
    }
  } catch {}

  return {
    code: "UNEXPECTED",
    reason: "UNHANDLED_ERROR",
    status,
  };
}
