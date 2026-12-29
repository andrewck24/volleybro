import {
  routeRequest,
  silenceConsoleError,
} from "@test/support/http/route-request";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { EntryType } from "@/entities/game";

const mockRecordEntriesController =
  vi.fn<(input: unknown) => Promise<unknown>>();

vi.mock("@/interface/controllers/game/entry.controller", () => ({
  recordEntriesController: mockRecordEntriesController,
}));

vi.mock("@/infrastructure/auth/auth", () => ({
  auth: { api: { getSession: vi.fn() } },
}));

const VALID_OBJECT_ID = "507f1f77bcf86cd799439011";

type RouteResponse = { status: number; json: () => Promise<unknown> };

let PUT: (
  req: never,
  props: { params: Promise<{ gameId: string }> },
) => Promise<RouteResponse>;

describe("PUT /api/games/[gameId]/sets/entries", () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    ({ PUT } = await import("../route"));
  });

  it("returns 400 when the body is not an array", async () => {
    const consoleSpy = silenceConsoleError();
    const req = routeRequest(
      `http://localhost/api/games/${VALID_OBJECT_ID}/sets/entries`,
      "PUT",
      {},
    );
    const props = { params: Promise.resolve({ gameId: VALID_OBJECT_ID }) };

    const res = await PUT(req as never, props);
    const body = (await res.json()) as { code: string };

    expect(res.status).toBe(400);
    expect(body.code).toBe("VALIDATION");
    expect(mockRecordEntriesController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  const rally = (overrides: Record<string, unknown> = {}) => ({
    type: EntryType.RALLY,
    id: "entry-1",
    seq: 0,
    at: "2026-03-01T10:00:00.000Z",
    home: { action: "attack-point", gamePlayerId: VALID_OBJECT_ID },
    away: { action: "defense-fault" },
    ...overrides,
  });

  const put = (body: unknown, query = "") =>
    PUT(
      routeRequest(
        `http://localhost/api/games/${VALID_OBJECT_ID}/sets/entries${query}`,
        "PUT",
        body,
      ) as never,
      { params: Promise.resolve({ gameId: VALID_OBJECT_ID }) },
    );

  const rallyBatch = (length: number) =>
    Array.from({ length }, (_, seq) => rally({ id: `entry-${seq}`, seq }));

  it("accepts an entry batch of 500", async () => {
    mockRecordEntriesController.mockResolvedValue({});

    const res = await put(rallyBatch(500));

    expect(res.status).toBe(200);
  });

  it("returns 400 before recording an entry batch of 501", async () => {
    const consoleSpy = silenceConsoleError();
    mockRecordEntriesController.mockResolvedValue({});

    try {
      const res = await put(rallyBatch(501));

      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({
        code: "VALIDATION",
        reason: "INVALID_INPUT",
      });
      expect(mockRecordEntriesController).not.toHaveBeenCalled();
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it("returns 400 for an invalid set index", async () => {
    const consoleSpy = silenceConsoleError();

    const res = await put([], "?si=-1");
    const body = (await res.json()) as { code: string };

    expect(res.status).toBe(400);
    expect(body.code).toBe("VALIDATION");
    expect(mockRecordEntriesController).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it.each([
    ["?si=2", 2],
    ["", 0],
  ])("passes set index from query %o as %o", async (query, setIndex) => {
    mockRecordEntriesController.mockResolvedValue({});

    await put([], query);

    expect(mockRecordEntriesController).toHaveBeenCalledWith({
      params: { gameId: VALID_OBJECT_ID, setIndex },
      data: [],
    });
  });

  it.each([
    ["names no action", { home: { gamePlayerId: VALID_OBJECT_ID } }],
    ["names an unknown action", { away: { action: "ace" } }],
    [
      "is in the format of move numbers",
      {
        win: true,
        home: { score: 1, type: 3, num: 4 },
        away: { score: 0, type: 5, num: 7 },
      },
    ],
    ["carries no time", { at: undefined }],
    [
      "carries an undeclared field nested in a side",
      {
        home: {
          action: "attack-point",
          gamePlayerId: VALID_OBJECT_ID,
          zone: 4,
        },
      },
    ],
  ])(
    "returns 400 before recording when the rally %s",
    async (_name, overrides) => {
      const consoleSpy = silenceConsoleError();

      const res = await put([rally(overrides)]);
      const body = (await res.json()) as { code: string; reason: string };

      expect(res.status).toBe(400);
      expect(body).toMatchObject({
        code: "VALIDATION",
        reason: "INVALID_INPUT",
      });
      expect(mockRecordEntriesController).not.toHaveBeenCalled();
      consoleSpy.mockRestore();
    },
  );
});
