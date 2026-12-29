import {
  routeRequest,
  silenceConsoleError,
} from "@test/support/http/route-request";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mockCreateGameController = vi.fn<(input: unknown) => Promise<unknown>>();
const mockFindGameSummariesController =
  vi.fn<(input: unknown) => Promise<unknown>>();

vi.mock("@/interface/controllers/game/game.controller", () => ({
  createGameController: mockCreateGameController,
}));

vi.mock("@/interface/controllers/game/game-summary.controller", () => ({
  findGameSummariesController: mockFindGameSummariesController,
}));

vi.mock("@/infrastructure/auth/auth", () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}));

let GET: (
  req: never,
) => Promise<{ status: number; json: () => Promise<unknown> }>;
let POST: (
  req: never,
) => Promise<{ status: number; json: () => Promise<unknown> }>;

describe("GET /api/games", () => {
  beforeAll(async () => {
    ({ GET } = await import("../route"));
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 when teamId query is missing", async () => {
    const consoleSpy = silenceConsoleError();
    const req = routeRequest("http://localhost/api/games", "GET");

    const res = await GET(req as never);
    const body = (await res.json()) as { reason: string; detail: string };

    expect(res.status).toBe(400);
    expect(body.reason).toBe("INVALID_INPUT");
    expect(mockFindGameSummariesController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("calls controller with teamId, lastId, and limit params", async () => {
    const summaries = { gameSummaries: [], hasMore: false, lastId: "" };
    const req = routeRequest(
      "http://localhost/api/games?ti=team-1&li=last-1&lm=5",
      "GET",
    );
    mockFindGameSummariesController.mockResolvedValue(summaries);

    const res = await GET(req as never);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual(summaries);
    expect(mockFindGameSummariesController).toHaveBeenCalledWith({
      params: { teamId: "team-1", lastId: "last-1", limit: 5 },
    });
  });

  it("uses default limit of 10 when not provided", async () => {
    const summaries = { gameSummaries: [], hasMore: false, lastId: "" };
    const req = routeRequest("http://localhost/api/games?ti=team-1", "GET");
    mockFindGameSummariesController.mockResolvedValue(summaries);

    await GET(req as never);

    expect(mockFindGameSummariesController).toHaveBeenCalledWith({
      params: { teamId: "team-1", lastId: undefined, limit: 10 },
    });
  });

  it.each(["abc", "0", "-5", "51"])("returns 400 for limit %s", async (lm) => {
    const consoleSpy = silenceConsoleError();
    const req = routeRequest(
      `http://localhost/api/games?ti=team-1&lm=${lm}`,
      "GET",
    );

    const res = await GET(req as never);
    const body = (await res.json()) as { code: string };

    expect(res.status).toBe(400);
    expect(body.code).toBe("VALIDATION");
    expect(mockFindGameSummariesController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});

describe("POST /api/games", () => {
  beforeAll(async () => {
    ({ POST } = await import("../route"));
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 when teamId query is missing", async () => {
    const consoleSpy = silenceConsoleError();
    const req = routeRequest("http://localhost/api/games", "POST", {
      info: { title: "Game 1" },
      teams: {},
    });

    const res = await POST(req as never);
    const body = (await res.json()) as { reason: string; detail: string };

    expect(res.status).toBe(400);
    expect(body.reason).toBe("INVALID_INPUT");
    expect(body).not.toHaveProperty("detail");
    expect(mockCreateGameController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("creates game when teamId query is provided", async () => {
    const createdGame = { id: "game-1" };
    const body = {
      info: {
        format: { maxSets: 3, targetScore: 25, decidingSetTargetScore: 15 },
      },
      teams: {
        home: { name: "A", players: [] },
        away: { name: "B" },
      },
    };
    const req = routeRequest(
      "http://localhost/api/games?ti=team-1",
      "POST",
      body,
    );
    mockCreateGameController.mockResolvedValue(createdGame);

    const res = await POST(req as never);
    const resBody = await res.json();

    expect(res.status).toBe(201);
    expect(resBody).toEqual(createdGame);
    expect(mockCreateGameController).toHaveBeenCalledWith({
      params: { teamId: "team-1" },
      data: body,
    });
  });

  it.each([
    ["a name over 20 characters", { name: "x".repeat(21) }],
    ["a short name over the display width", { nickname: "海風排球隊" }],
  ])("returns 400 for a team with %s", async (_label, change) => {
    const consoleSpy = silenceConsoleError();
    const req = routeRequest("http://localhost/api/games?ti=team-1", "POST", {
      info: {
        format: { maxSets: 3, targetScore: 25, decidingSetTargetScore: 15 },
      },
      teams: {
        home: { name: "A", players: [] },
        away: { name: "B", ...change },
      },
    });

    const res = await POST(req as never);

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "VALIDATION" });
    expect(mockCreateGameController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it.each([
    ["an even set count", { maxSets: 4 }],
    ["no target score", { targetScore: undefined }],
    ["a target score of 0", { targetScore: 0 }],
    ["a target score of 100", { targetScore: 100 }],
    ["a fractional target score", { targetScore: 21.5 }],
    ["deciding points of 0", { decidingSetTargetScore: 0 }],
    ["deciding points of 100", { decidingSetTargetScore: 100 }],
  ])("returns 400 for a match format with %s", async (_label, change) => {
    const consoleSpy = silenceConsoleError();
    const format = { maxSets: 3, targetScore: 25, decidingSetTargetScore: 15 };
    const req = routeRequest("http://localhost/api/games?ti=team-1", "POST", {
      info: { format: { ...format, ...change } },
      teams: { home: { name: "A", players: [] }, away: { name: "B" } },
    });

    const res = await POST(req as never);

    expect(res.status).toBe(400);
    expect(mockCreateGameController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("returns 400 for a body with an undeclared field", async () => {
    const consoleSpy = silenceConsoleError();
    const req = routeRequest("http://localhost/api/games?ti=team-1", "POST", {
      info: { title: "Game 1" },
      teams: {},
    });

    const res = await POST(req as never);
    const body = (await res.json()) as { code: string };

    expect(res.status).toBe(400);
    expect(body.code).toBe("VALIDATION");
    expect(mockCreateGameController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
