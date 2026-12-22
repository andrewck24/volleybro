import {
  routeRequest,
  silenceConsoleError,
} from "@test/support/http/route-request";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockController = jest.fn<(input: unknown) => Promise<unknown>>();

jest.mock("@/interface/controllers/game/game.controller", () => ({
  changeScoringController: mockController,
}));

jest.mock("@/lib/auth", () => ({
  auth: { api: { getSession: jest.fn() } },
}));

const VALID_OBJECT_ID = "507f1f77bcf86cd799439011";
const expected = { setCount: 5, targetScore: 25, decidingSetPoints: 15 };
const requested = { setCount: 3, targetScore: 21, decidingSetPoints: 15 };

let PUT: (
  req: never,
  props: { params: Promise<{ gameId: string }> },
) => Promise<{ status: number; json: () => Promise<unknown> }>;

const put = (body: unknown, gameId = VALID_OBJECT_ID) =>
  PUT(
    routeRequest(
      `http://localhost/api/games/${gameId}/scoring`,
      "PUT",
      body,
    ) as never,
    { params: Promise.resolve({ gameId }) },
  );

describe("PUT /api/games/[gameId]/scoring", () => {
  beforeEach(async () => {
    jest.resetModules();
    jest.clearAllMocks();
    ({ PUT } = await import("../route"));
  });

  it.each([
    ["no expected format", { requested }],
    ["no requested format", { expected }],
    [
      "a set count of 2",
      { expected, requested: { ...requested, setCount: 2 } },
    ],
    [
      "a target score of 0",
      { expected, requested: { ...requested, targetScore: 0 } },
    ],
    [
      "deciding points of 100",
      { expected, requested: { ...requested, decidingSetPoints: 100 } },
    ],
    ["an undeclared field", { expected, requested, win: true }],
  ])("returns 400 for %s", async (_label, body) => {
    const consoleSpy = silenceConsoleError();

    const res = await put(body);

    expect(res.status).toBe(400);
    expect(mockController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("returns 400 for an invalid game id", async () => {
    const consoleSpy = silenceConsoleError();

    const res = await put({ expected, requested }, "not-an-id");

    expect(res.status).toBe(400);
    expect(mockController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("accepts the format an older match was opened with", async () => {
    mockController.mockResolvedValue({ id: VALID_OBJECT_ID });
    const older = { setCount: 7, targetScore: null, decidingSetPoints: 0 };

    const res = await put({ expected: older, requested });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: VALID_OBJECT_ID });
    expect(mockController).toHaveBeenCalledWith({
      params: { gameId: VALID_OBJECT_ID },
      data: { expected: older, requested },
    });
  });
});
