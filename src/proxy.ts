import { getSessionCookie } from "better-auth/cookies";
import { AuthReason } from "@/entities/errors";
import { auth } from "@/lib/auth";
import {
  apiAuthPrefix,
  authRoutes,
  DEFAULT_SIGN_IN_REDIRECT,
  publicRoutes,
} from "@/lib/features/auth/routes";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  const { nextUrl } = request;

  if (nextUrl.pathname.startsWith(apiAuthPrefix)) return NextResponse.next();

  if (nextUrl.pathname.startsWith("/api")) {
    const sessionToken = getSessionCookie(request);
    if (!sessionToken) {
      return NextResponse.json(
        { code: "AUTHENTICATION", reason: AuthReason.SESSION_REQUIRED },
        { status: 401 },
      );
    }
    return NextResponse.next();
  }

  if (
    nextUrl.pathname.startsWith("/apple-splash/") ||
    nextUrl.pathname === "/connection-error"
  ) {
    return NextResponse.next();
  }

  let isSignedIn = false;
  if (getSessionCookie(request)) {
    try {
      isSignedIn = !!(await auth.api.getSession({ headers: request.headers }));
    } catch (error) {
      console.error("Session check failed", error);
      return NextResponse.rewrite(new URL("/connection-error", nextUrl));
    }
  }
  const isPublicRoute = publicRoutes.includes(nextUrl.pathname);
  const isAuthRoute = authRoutes.includes(nextUrl.pathname);

  if (isAuthRoute) {
    if (isSignedIn) {
      return NextResponse.redirect(new URL(DEFAULT_SIGN_IN_REDIRECT, nextUrl));
    }
    return NextResponse.next();
  }

  if (!isSignedIn && !isPublicRoute) {
    return NextResponse.redirect(new URL("/auth/sign-in", nextUrl));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!.*\\..*|_next).*)", "/", "/(api|trpc)(.*)"],
};
