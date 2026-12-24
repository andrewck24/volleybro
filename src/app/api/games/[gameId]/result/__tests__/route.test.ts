import {
  routeRequest,
  silenceConsoleError,
} from "@test/support/http/route-request";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockController = jest.fn<(input: unknown) => Promise<unknown>>();

jest.mock("@/interface/controllers/game/game.controller", () => ({
  changeMatchResultController: mockController,
}));

jest.mock("@/lib/auth", () => ({
  auth: { api: { getSession: jest.fn() } },
}));

const VALID_OBJECT_ID = "507f1f77bcf86cd799439011";
const VALID_BODY = {
  expected: { sets: [null], match: null },
  requested: { winner: "draw", sets: [{ setIndex: 0, winner: "home" }] },
};

let PUT: (
  req: never,
  props: { params: Promise<{ gameId: string }> },
) => Promise<{ status: number; json: () => Promise<unknown> }>;

const put = (body: unknown, { gameId = VALID_OBJECT_ID, query = "" } = {}) =>
  PUT(
    routeRequest(
      `http://localhost/api/games/${gameId}/result${query}`,
      "PUT",
      body,
    ) as never,
    { params: Promise.resolve({ gameId }) },
  );

describe("PUT /api/games/[gameId]/result", () => {
  beforeEach(async () => {
    jest.resetModules();
    jest.clearAllMocks();
    ({ PUT } = await import("../route"));
  });

  it.each([
    ["no expected result", { requested: null }],
    ["no requested result", { expected: VALID_BODY.expected }],
    [
      "a set left without a winner",
      { ...VALID_BODY, requested: { winner: "home", sets: [{ setIndex: 0 }] } },
    ],
    ["an undeclared field", { ...VALID_BODY, win: true }],
  ])("returns 400 for %s", async (_label, body) => {
    const consoleSpy = silenceConsoleError();

    const res = await put(body);

    expect(res.status).toBe(400);
    expect(mockController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("passes a valid command on", async () => {
    mockController.mockResolvedValue({ id: VALID_OBJECT_ID });

    const res = await put(VALID_BODY);

    expect(res.status).toBe(200);
    expect(mockController).toHaveBeenCalledWith({
      params: { gameId: VALID_OBJECT_ID },
      data: VALID_BODY,
    });
  });
});
