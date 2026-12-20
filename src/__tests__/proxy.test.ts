jest.mock("next/server", () => ({
  NextResponse: {
    next: jest.fn(() => ({ status: 200, json: async () => ({}) })),
    redirect: jest.fn((url: URL) => ({
      status: 302,
      headers: { location: url.toString() },
      json: async () => ({}),
    })),
    rewrite: jest.fn((url: URL) => ({
      headers: { "x-middleware-rewrite": url.toString() },
    })),
    json: jest.fn((body: unknown, init?: ResponseInit) => ({
      status: init?.status ?? 200,
      json: async () => body,
    })),
  },
}));

jest.mock("better-auth/cookies", () => ({
  getSessionCookie: jest.fn(),
}));

import { proxy } from "@/proxy";

jest.mock("next/headers", () => ({
  headers: jest.fn().mockResolvedValue(new Headers()),
}));

jest.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: jest.fn(),
    },
  },
}));

import { getSessionCookie } from "better-auth/cookies";
import { auth } from "@/lib/auth";
const mockGetSessionCookie = getSessionCookie as jest.Mock;
const mockGetSession = auth.api.getSession as unknown as jest.Mock;

const makeRequest = (pathname: string) => ({
  nextUrl: new URL(`http://localhost${pathname}`),
  url: `http://localhost${pathname}`,
  headers: new Headers(),
});

describe("proxy — API authentication gate", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("unauthenticated API request", () => {
    it("returns 401 JSON for /api/* without session cookie", async () => {
      mockGetSessionCookie.mockReturnValue(null);
      const res = await proxy(makeRequest("/api/teams") as never);
      const body = await res.json();

      expect(res.status).toBe(401);
      expect(body).toEqual({
        code: "AUTHENTICATION",
        reason: "SESSION_REQUIRED",
      });
    });

    it("serializes a closed set of keys, matching the Node handler", async () => {
      mockGetSessionCookie.mockReturnValue(null);
      const res = await proxy(makeRequest("/api/teams") as never);
      const body = await res.json();

      expect(Object.keys(body as object).sort()).toEqual(["code", "reason"]);
    });
  });

  describe("auth API routes are excluded from the check", () => {
    it("passes /api/auth/* through without session cookie check", async () => {
      mockGetSession.mockResolvedValue(null);
      const res = await proxy(makeRequest("/api/auth/sign-in") as never);
      expect(res.status).not.toBe(401);
      expect(mockGetSessionCookie).not.toHaveBeenCalled();
    });
  });

  describe("authenticated API request", () => {
    it("passes /api/* through when session cookie is present", async () => {
      mockGetSessionCookie.mockReturnValue("mock-session-token");
      const res = await proxy(makeRequest("/api/teams") as never);
      expect(res.status).not.toBe(401);
    });
  });
});

describe("proxy — page session failures", () => {
  it.each(["/", "/auth/sign-in"])(
    "serves %s without a session cookie",
    async (path) => {
      mockGetSessionCookie.mockReturnValue(null);
      mockGetSession.mockRejectedValue(new Error("Database unavailable"));

      await expect(proxy(makeRequest(path) as never)).resolves.toMatchObject({
        status: 200,
      });
    },
  );

  it("rewrites to the connection error page when a request with a session cookie cannot check its session", async () => {
    mockGetSessionCookie.mockReturnValue("mock-session-token");
    mockGetSession.mockRejectedValue(new Error("Database unavailable"));
    const log = jest.spyOn(console, "error").mockImplementation(() => {});

    try {
      await expect(
        proxy(makeRequest("/home?view=recent") as never),
      ).resolves.toMatchObject({
        headers: {
          "x-middleware-rewrite": "http://localhost/connection-error",
        },
      });
    } finally {
      log.mockRestore();
    }
  });
});
