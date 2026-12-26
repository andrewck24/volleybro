import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { ZodError } from "zod";
import {
  AppError,
  AuthenticationError,
  ConflictError,
  UnexpectedError,
  ValidationError,
  AuthReason,
  CommonReason,
} from "@/entities/errors";
import { connectToMongoDB } from "@/infrastructure/db/mongoose/connect-to-mongodb";
import { auth } from "@/infrastructure/auth/auth";

type RouteHandler<T extends Response = NextResponse> = (
  req: NextRequest,
) => Promise<T>;
type AuthedRouteHandler = (
  req: NextRequest,
  ctx: { userId: string; email: string },
) => Promise<NextResponse>;

function toFieldPath(issue: unknown): (string | number)[] {
  const path = (issue as { path?: unknown })?.path;
  if (!Array.isArray(path)) return [];
  return path.filter(
    (segment): segment is string | number =>
      typeof segment === "string" || typeof segment === "number",
  );
}

function serializeError(error: AppError): Record<string, unknown> {
  const body: Record<string, unknown> = {
    code: error.code,
    reason: error.reason,
  };
  if (error instanceof ValidationError && error.details !== undefined) {
    body.details = error.details.map(toFieldPath);
  }
  if (error instanceof ConflictError && error.current !== undefined) {
    body.current = error.current;
  }
  return body;
}

function logError(error: AppError | Error, req: NextRequest): void {
  const url = new URL(req.url);
  const base = {
    path: url.pathname,
    method: req.method,
    timestamp: new Date().toISOString(),
  };

  if (error instanceof UnexpectedError) {
    const original =
      error.originalError instanceof Error ? error.originalError : error;
    console.error(
      JSON.stringify({
        level: "error",
        code: error.code,
        reason: error.reason,
        message: error.message,
        stack: original.stack,
        ...base,
      }),
    );
  } else if (error instanceof AppError) {
    console.error(
      JSON.stringify({
        level: "warn",
        code: error.code,
        reason: error.reason,
        message: error.message,
        ...base,
      }),
    );
  } else {
    console.error(
      JSON.stringify({
        level: "error",
        code: "UNEXPECTED",
        reason: CommonReason.UNHANDLED_ERROR,
        message: error.message,
        stack: error.stack,
        ...base,
      }),
    );
  }
}

export function withErrorHandler<T extends Response>(
  handler: RouteHandler<T>,
): RouteHandler<T | NextResponse> {
  return async (req: NextRequest) => {
    try {
      await connectToMongoDB();
      return await handler(req);
    } catch (raw) {
      let error: AppError;
      if (raw instanceof AppError) {
        error = raw;
      } else if (raw instanceof ZodError) {
        error = new ValidationError(
          CommonReason.INVALID_INPUT,
          "Request data failed validation",
          undefined,
          raw.issues,
        );
      } else {
        error = new UnexpectedError(
          CommonReason.UNHANDLED_ERROR,
          "An unexpected error occurred",
          raw instanceof Error ? raw.message : String(raw),
          raw,
        );
      }

      logError(error, req);

      return NextResponse.json(serializeError(error), {
        status: error.httpStatus,
      });
    }
  };
}

export function withAuth(handler: AuthedRouteHandler): RouteHandler {
  return withErrorHandler(async (req: NextRequest) => {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      throw new AuthenticationError(
        AuthReason.SESSION_REQUIRED,
        "Authentication is required to access this resource",
      );
    }

    return handler(req, { userId: session.user.id, email: session.user.email });
  });
}
