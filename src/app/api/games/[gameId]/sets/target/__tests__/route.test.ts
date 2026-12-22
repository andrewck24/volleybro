import {
  routeRequest,
  silenceConsoleError,
} from "@test/support/http/route-request";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockController = jest.fn<(input: unknown) => Promise<unknown>>();

jest.mock("@/interface/controllers/game/set.controller", () => ({
  changeTargetScoreController: mockController,
}));

jest.mock("@/lib/auth", () => ({
  auth: { api: { getSession: jest.fn() } },
}));

const VALID_OBJECT_ID = "507f1f77bcf86cd799439011";
const VALID_BODY = { expected: 25, requested: 21 };

let PUT: (
  req: never,
  props: { params: Promise<{ gameId: string }> },
) => Promise<{ status: number; json: () => Promise<unknown> }>;

const put = (body: unknown, { gameId = VALID_OBJECT_ID, query = "" } = {}) =>
  PUT(
    routeRequest(
      `http://localhost/api/games/${gameId}/sets/target${query}`,
      "PUT",
      body,
    ) as never,
    { params: Promise.resolve({ gameId }) },
  );

describe("PUT /api/games/[gameId]/sets/target", () => {
  beforeEach(async () => {
    jest.resetModules();
    jest.clearAllMocks();
    ({ PUT } = await import("../route"));
  });

  it.each([
    ["no expected value", { requested: 21 }],
    ["no requested value", { expected: 25 }],
    ["a requested value of 0", { ...VALID_BODY, requested: 0 }],
    ["a requested value of 100", { ...VALID_BODY, requested: 100 }],
    ["a fractional requested value", { ...VALID_BODY, requested: 21.5 }],
    ["an undeclared field", { ...VALID_BODY, win: true }],
  ])("returns 400 for %s", async (_label, body) => {
    const consoleSpy = silenceConsoleError();

    const res = await put(body);

    expect(res.status).toBe(400);
    expect(mockController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it.each([
    ["set index", { query: "?si=-1" }],
    ["game id", { gameId: "not-an-id" }],
  ])("returns 400 for an invalid %s", async (_label, target) => {
    const consoleSpy = silenceConsoleError();

    const res = await put(VALID_BODY, target);

    expect(res.status).toBe(400);
    expect(mockController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it.each([100, null])(
    "accepts %p as the value an older set was opened with",
    async (expected) => {
      mockController.mockResolvedValue({ id: VALID_OBJECT_ID });

      const res = await put({ expected, requested: 21 }, { query: "?si=2" });

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ id: VALID_OBJECT_ID });
      expect(mockController).toHaveBeenCalledWith({
        params: { gameId: VALID_OBJECT_ID, setIndex: 2 },
        data: { expected, requested: 21 },
      });
    },
  );
});
