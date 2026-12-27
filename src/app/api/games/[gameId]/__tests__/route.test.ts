import {
  routeRequest,
  silenceConsoleError,
} from "@test/support/http/route-request";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockFindGameController = vi.fn<(input: unknown) => Promise<unknown>>();

const mockUpdateMatchInfoController = vi.fn();

vi.mock("@/interface/controllers/game/game.controller", () => ({
  updateMatchInfoController: mockUpdateMatchInfoController,
  findGameController: mockFindGameController,
}));

vi.mock("@/infrastructure/auth/auth", () => ({
  auth: { api: { getSession: vi.fn() } },
}));

const GAME_ID = "665f1c2b9d3e4a0012345678";

type RouteResponse = { status: number; json: () => Promise<unknown> };

let GET: (req: never, props: never) => Promise<RouteResponse>;
let NotFoundError: typeof import("@/entities/errors").NotFoundError;

const get = (gameId: string) =>
  GET(
    routeRequest(`http://localhost/api/games/${gameId}`, "GET") as never,
    { params: Promise.resolve({ gameId }) } as never,
  );

describe("GET /api/games/[gameId]", () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    ({ GET } = await import("../route"));
    ({ NotFoundError } = await import("@/entities/errors"));
  });

  it("returns 400 for a gameId that is not an ObjectId", async () => {
    const consoleSpy = silenceConsoleError();

    const res = await get("game-1");
    const body = (await res.json()) as { code: string };

    expect(res.status).toBe(400);
    expect(body.code).toBe("VALIDATION");
    expect(mockFindGameController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("returns 200 with the game the controller finds", async () => {
    const game = { id: GAME_ID };
    mockFindGameController.mockResolvedValue(game);

    const res = await get(GAME_ID);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(game);
    expect(mockFindGameController).toHaveBeenCalledWith({
      params: { id: GAME_ID },
    });
  });

  it("returns 404 when the controller finds no game", async () => {
    const consoleSpy = silenceConsoleError();
    mockFindGameController.mockRejectedValue(
      new NotFoundError("GAME_NOT_FOUND", "Game not found"),
    );

    const res = await get(GAME_ID);
    const body = (await res.json()) as { code: string };

    expect(res.status).toBe(404);
    expect(body.code).toBe("NOT_FOUND");
    consoleSpy.mockRestore();
  });
});

describe("PATCH /api/games/[gameId]", () => {
  it.each([
    ["an overlong short name", { awayNickname: "海風排球隊" }],
    ["an overlong full name", { homeName: "x".repeat(21) }],
    [
      "an attempt to update the team owner",
      { homeName: "海風", teamId: GAME_ID },
    ],
    ["an empty change", {}],
  ])("rejects %s", async (_case, body) => {
    const consoleSpy = silenceConsoleError();
    try {
      const { PATCH } = await import("../route");
      const response = await PATCH(
        routeRequest(
          `http://localhost/api/games/${GAME_ID}`,
          "PATCH",
          body,
        ) as never,
        { params: Promise.resolve({ gameId: GAME_ID }) },
      );

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ code: "VALIDATION" });
      expect(mockUpdateMatchInfoController).not.toHaveBeenCalled();
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
