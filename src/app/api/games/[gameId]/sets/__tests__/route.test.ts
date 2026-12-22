import {
  routeRequest,
  silenceConsoleError,
} from "@test/support/http/route-request";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockCreateSetController = jest.fn<(input: unknown) => Promise<unknown>>();
const mockUpdateSetController = jest.fn<(input: unknown) => Promise<unknown>>();

jest.mock("@/interface/controllers/game/set.controller", () => ({
  createSetController: mockCreateSetController,
  updateSetController: mockUpdateSetController,
}));

jest.mock("@/lib/auth", () => ({
  auth: { api: { getSession: jest.fn() } },
}));

const VALID_OBJECT_ID = "507f1f77bcf86cd799439011";
const VALID_LINEUP = {
  options: { liberoReplaceMode: 0, liberoReplacePosition: "" },
  starting: [],
  liberos: [],
  substitutes: [],
};

type RouteResponse = { status: number; json: () => Promise<unknown> };

let POST: (
  req: never,
  props: { params: Promise<{ gameId: string }> },
) => Promise<RouteResponse>;
let PUT: (
  req: never,
  props: { params: Promise<{ gameId: string }> },
) => Promise<RouteResponse>;

describe("POST /api/games/[gameId]/sets", () => {
  beforeEach(async () => {
    jest.resetModules();
    jest.clearAllMocks();
    ({ POST } = await import("../route"));
  });

  it("returns 400 for a body with an undeclared field", async () => {
    const consoleSpy = silenceConsoleError();
    const req = routeRequest(
      `http://localhost/api/games/${VALID_OBJECT_ID}/sets`,
      "POST",
      { lineup: {}, options: {}, targetScore: 25, extra: true },
    );
    const props = { params: Promise.resolve({ gameId: VALID_OBJECT_ID }) };

    const res = await POST(req as never, props);
    const body = (await res.json()) as { code: string };

    expect(res.status).toBe(400);
    expect(body.code).toBe("VALIDATION");
    expect(mockCreateSetController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["empty object", {}],
    ["non-array starting", { ...VALID_LINEUP, starting: "nope" }],
    ["non-array liberos", { ...VALID_LINEUP, liberos: 42 }],
    ["non-array substitutes", { ...VALID_LINEUP, substitutes: null }],
  ])("returns 400 for a malformed lineup (%s)", async (_label, lineup) => {
    const consoleSpy = silenceConsoleError();
    const req = routeRequest(
      `http://localhost/api/games/${VALID_OBJECT_ID}/sets`,
      "POST",
      { lineup, options: { serve: "home" }, targetScore: 25 },
    );
    const props = { params: Promise.resolve({ gameId: VALID_OBJECT_ID }) };

    const res = await POST(req as never, props);
    const body = (await res.json()) as { code: string };

    expect(res.status).toBe(400);
    expect(body.code).toBe("VALIDATION");
    expect(mockCreateSetController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it.each([undefined, null, 0, 100, 21.5, "21"])(
    "returns 400 for a target score of %p",
    async (targetScore) => {
      const consoleSpy = silenceConsoleError();
      const req = routeRequest(
        `http://localhost/api/games/${VALID_OBJECT_ID}/sets`,
        "POST",
        { lineup: VALID_LINEUP, options: { serve: "home" }, targetScore },
      );
      const props = { params: Promise.resolve({ gameId: VALID_OBJECT_ID }) };

      const res = await POST(req as never, props);

      expect(res.status).toBe(400);
      expect(mockCreateSetController).not.toHaveBeenCalled();
      consoleSpy.mockRestore();
    },
  );
});

describe("PUT /api/games/[gameId]/sets", () => {
  beforeEach(async () => {
    jest.resetModules();
    jest.clearAllMocks();
    ({ PUT } = await import("../route"));
  });

  it("returns 400 for a body with an undeclared field", async () => {
    const consoleSpy = silenceConsoleError();
    const req = routeRequest(
      `http://localhost/api/games/${VALID_OBJECT_ID}/sets`,
      "PUT",
      { options: {}, extra: true },
    );
    const props = { params: Promise.resolve({ gameId: VALID_OBJECT_ID }) };

    const res = await PUT(req as never, props);
    const body = (await res.json()) as { code: string };

    expect(res.status).toBe(400);
    expect(body.code).toBe("VALIDATION");
    expect(mockUpdateSetController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});

describe.each([
  [
    "POST",
    { lineup: VALID_LINEUP, options: { serve: "home" }, targetScore: 25 },
  ],
  ["PUT", { options: { serve: "home" } }],
] as const)("%s /api/games/[gameId]/sets set index", (method, data) => {
  let handler: typeof POST;
  const mockController =
    method === "POST" ? mockCreateSetController : mockUpdateSetController;
  const send = (query: string) =>
    handler(
      routeRequest(
        `http://localhost/api/games/${VALID_OBJECT_ID}/sets${query}`,
        method,
        data,
      ) as never,
      { params: Promise.resolve({ gameId: VALID_OBJECT_ID }) },
    );

  beforeEach(async () => {
    jest.resetModules();
    jest.clearAllMocks();
    const route = await import("../route");
    handler = method === "POST" ? route.POST : route.PUT;
  });

  it("returns 400 for an invalid set index", async () => {
    const consoleSpy = silenceConsoleError();

    const res = await send("?si=-1");
    const body = (await res.json()) as { code: string };

    expect(res.status).toBe(400);
    expect(body.code).toBe("VALIDATION");
    expect(mockController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it.each([
    ["?si=2", 2],
    ["", 0],
  ])("passes set index from query %p as %p", async (query, setIndex) => {
    mockController.mockResolvedValue({});

    await send(query);

    expect(mockController).toHaveBeenCalledWith({
      params: { gameId: VALID_OBJECT_ID, setIndex },
      data,
    });
  });
});
