import {
  routeRequest,
  silenceConsoleError,
} from "@test/support/http/route-request";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mockGetTeamController =
  vi.fn<(input: unknown) => Promise<Record<string, unknown> | null>>();
const mockUpdateTeamController =
  vi.fn<(teamId: string, data: unknown) => Promise<Record<string, unknown>>>();
const mockGetSession = vi.fn<() => Promise<unknown>>();
const mockMakeAuthorizationService = vi.fn<() => unknown>();

vi.mock("@/interface/controllers/team/get-team.controller", () => ({
  getTeamController: mockGetTeamController,
}));

vi.mock("@/interface/controllers/team/update-team.controller", () => ({
  updateTeamController: mockUpdateTeamController,
}));

vi.mock("@/infrastructure/auth/auth", () => ({
  auth: {
    api: {
      getSession: mockGetSession,
    },
  },
}));

vi.mock("@/infrastructure/auth/services", () => ({
  makeAuthorizationService: mockMakeAuthorizationService,
}));

const VALID_OBJECT_ID = "507f1f77bcf86cd799439011";

type RouteResponse = { status: number; json: () => Promise<unknown> };

let GET: (
  req: never,
  props: { params: Promise<{ teamId: string }> },
) => Promise<RouteResponse>;

let PATCH: (
  req: never,
  props: { params: Promise<{ teamId: string }> },
) => Promise<RouteResponse>;

describe("GET /api/teams/[teamId]", () => {
  const SESSION = { user: { id: "user-1" } };

  beforeAll(async () => {
    ({ GET, PATCH } = await import("../route"));
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue(SESSION);
  });

  it("returns 401 when session is missing", async () => {
    const consoleSpy = silenceConsoleError();
    mockGetSession.mockResolvedValue(null);
    const req = routeRequest(
      `http://localhost/api/teams/${VALID_OBJECT_ID}`,
      "GET",
    );
    const props = { params: Promise.resolve({ teamId: VALID_OBJECT_ID }) };

    const res = await GET(req as never, props);

    expect(res.status).toBe(401);
    expect(mockGetTeamController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("returns 400 with VALIDATION code for invalid teamId format", async () => {
    const consoleSpy = silenceConsoleError();
    const req = routeRequest("http://localhost/api/teams/undefined", "GET");
    const props = { params: Promise.resolve({ teamId: "undefined" }) };

    const res = await GET(req as never, props);
    const body = (await res.json()) as { code: string; reason: string };

    expect(res.status).toBe(400);
    expect(body.code).toBe("VALIDATION");
    expect(mockGetTeamController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("returns 400 with VALIDATION code for arbitrary non-ObjectId string", async () => {
    const consoleSpy = silenceConsoleError();
    const req = routeRequest("http://localhost/api/teams/abc", "GET");
    const props = { params: Promise.resolve({ teamId: "abc" }) };

    const res = await GET(req as never, props);
    const body = (await res.json()) as { code: string };

    expect(res.status).toBe(400);
    expect(body.code).toBe("VALIDATION");
    consoleSpy.mockRestore();
  });

  it("returns 404 with NOT_FOUND code when valid ObjectId but team not found", async () => {
    const consoleSpy = silenceConsoleError();
    mockGetTeamController.mockResolvedValue(null);
    const req = routeRequest(
      `http://localhost/api/teams/${VALID_OBJECT_ID}`,
      "GET",
    );
    const props = { params: Promise.resolve({ teamId: VALID_OBJECT_ID }) };

    const res = await GET(req as never, props);
    const body = (await res.json()) as { code: string; reason: string };

    expect(res.status).toBe(404);
    expect(body.code).toBe("NOT_FOUND");
    expect(mockGetTeamController).toHaveBeenCalledWith({
      teamId: VALID_OBJECT_ID,
      userId: "user-1",
    });
    consoleSpy.mockRestore();
  });

  it("returns 200 with team data when team found", async () => {
    const team = { id: VALID_OBJECT_ID, name: "Test Team" };
    mockGetTeamController.mockResolvedValue(team);
    const req = routeRequest(
      `http://localhost/api/teams/${VALID_OBJECT_ID}`,
      "GET",
    );
    const props = { params: Promise.resolve({ teamId: VALID_OBJECT_ID }) };

    const res = await GET(req as never, props);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual(team);
  });
});

describe("PATCH /api/teams/[teamId]", () => {
  const SESSION = { user: { id: "user-1" } };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue(SESSION);
    mockMakeAuthorizationService.mockReturnValue({
      verifyIsTeamAdmin: vi
        .fn<() => Promise<void>>()
        .mockResolvedValue(undefined),
    });
  });

  it("returns 401 when session is missing", async () => {
    const consoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockGetSession.mockResolvedValue(null);
    const req = routeRequest(
      `http://localhost/api/teams/${VALID_OBJECT_ID}`,
      "PATCH",
      { name: "New Name" },
    );
    const props = { params: Promise.resolve({ teamId: VALID_OBJECT_ID }) };

    const res = await PATCH(req as never, props);

    expect(res.status).toBe(401);
    consoleSpy.mockRestore();
  });

  it("returns 400 when teamId is not a valid ObjectId", async () => {
    const consoleSpy = silenceConsoleError();
    const req = routeRequest("http://localhost/api/teams/bad-id", "PATCH", {
      name: "New Name",
    });
    const props = { params: Promise.resolve({ teamId: "bad-id" }) };

    const res = await PATCH(req as never, props);
    const body = (await res.json()) as { code: string };

    expect(res.status).toBe(400);
    expect(body.code).toBe("VALIDATION");
    consoleSpy.mockRestore();
  });

  it("returns 200 with updated team on valid request", async () => {
    const updated = { id: VALID_OBJECT_ID, name: "New Name" };
    mockUpdateTeamController.mockResolvedValue(updated);
    const req = routeRequest(
      `http://localhost/api/teams/${VALID_OBJECT_ID}`,
      "PATCH",
      { name: "New Name" },
    );
    const props = { params: Promise.resolve({ teamId: VALID_OBJECT_ID }) };

    const res = await PATCH(req as never, props);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual(updated);
    expect(mockUpdateTeamController).toHaveBeenCalledWith(VALID_OBJECT_ID, {
      name: "New Name",
      nickname: undefined,
    });
  });

  it("returns 400 for a nickname over the display width", async () => {
    const consoleSpy = silenceConsoleError();
    const req = routeRequest(
      `http://localhost/api/teams/${VALID_OBJECT_ID}`,
      "PATCH",
      { nickname: "海風排球隊" },
    );
    const props = { params: Promise.resolve({ teamId: VALID_OBJECT_ID }) };

    const res = await PATCH(req as never, props);

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "VALIDATION" });
    expect(mockUpdateTeamController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("returns 200 for the payload the edit-team form actually sends", async () => {
    const updated = { id: VALID_OBJECT_ID, name: "RyuJin", nickname: "RYUJIN" };
    mockUpdateTeamController.mockResolvedValue(updated);
    const req = routeRequest(
      `http://localhost/api/teams/${VALID_OBJECT_ID}`,
      "PATCH",
      { name: "RyuJin", nickname: "RYUJIN" },
    );
    const props = { params: Promise.resolve({ teamId: VALID_OBJECT_ID }) };

    const res = await PATCH(req as never, props);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual(updated);
    expect(mockUpdateTeamController).toHaveBeenCalledWith(VALID_OBJECT_ID, {
      name: "RyuJin",
      nickname: "RYUJIN",
    });
  });

  it("returns 400 for a body with an undeclared field", async () => {
    const consoleSpy = silenceConsoleError();
    const req = routeRequest(
      `http://localhost/api/teams/${VALID_OBJECT_ID}`,
      "PATCH",
      { name: "New Name", extra: true },
    );
    const props = { params: Promise.resolve({ teamId: VALID_OBJECT_ID }) };

    const res = await PATCH(req as never, props);
    const body = (await res.json()) as { code: string };

    expect(res.status).toBe(400);
    expect(body.code).toBe("VALIDATION");
    expect(mockUpdateTeamController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
