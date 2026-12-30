import type { MockInstance } from "vitest";
import {
  API_UNAUTHORIZED_EVENT,
  ApiClientError,
  apiClient,
} from "@/lib/api/api-client";
import { http, HttpResponse } from "msw";

import { server } from "@test/support/msw/server";

const respond = (status: number, body: object) =>
  server.use(http.get("/api/test", () => HttpResponse.json(body, { status })));

describe("apiClient", () => {
  let dispatchSpy: MockInstance;

  beforeEach(() => {
    dispatchSpy = vi.spyOn(window, "dispatchEvent");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("carries the current value a conflict answers with", async () => {
    respond(409, {
      code: "CONFLICT",
      reason: "TARGET_SCORE_CHANGED",
      current: 21,
    });

    await expect(apiClient("/api/test")).rejects.toMatchObject({
      status: 409,
      reason: "TARGET_SCORE_CHANGED",
      current: 21,
    });
  });

  describe("on 401 response", () => {
    beforeEach(() => {
      respond(401, {
        code: "AUTHENTICATION",
        reason: "SESSION_REQUIRED",
        detail: "Authentication is required",
      });
    });

    it("dispatches api:unauthorized CustomEvent", async () => {
      await expect(apiClient("/api/test")).rejects.toThrow(ApiClientError);
      const unauthorizedCalls = dispatchSpy.mock.calls.filter(
        ([e]) => e instanceof CustomEvent && e.type === API_UNAUTHORIZED_EVENT,
      );
      expect(unauthorizedCalls).toHaveLength(1);
    });

    it("throws ApiClientError with status 401 after dispatching event", async () => {
      const order: string[] = [];
      dispatchSpy.mockImplementation((e: Event) => {
        if (e instanceof CustomEvent && e.type === API_UNAUTHORIZED_EVENT) {
          order.push("dispatch");
        }
        return true;
      });

      let caught: unknown;
      try {
        await apiClient("/api/test");
      } catch (e) {
        order.push("throw");
        caught = e;
      }

      expect(caught).toBeInstanceOf(ApiClientError);
      expect((caught as ApiClientError).status).toBe(401);
      expect(order).toEqual(["dispatch", "throw"]);
    });
  });

  describe("on non-401 error response", () => {
    it("does NOT dispatch api:unauthorized for 409", async () => {
      respond(409, {
        code: "CONFLICT",
        reason: "ALREADY_EXISTS",
        detail: "Already exists",
      });

      await expect(apiClient("/api/test")).rejects.toThrow(ApiClientError);
      const unauthorizedCalls = dispatchSpy.mock.calls.filter(
        ([e]) => e instanceof CustomEvent && e.type === API_UNAUTHORIZED_EVENT,
      );
      expect(unauthorizedCalls).toHaveLength(0);
    });
  });

  describe("on success response", () => {
    it("returns parsed JSON and does not dispatch any event", async () => {
      respond(200, { id: "123" });

      const result = await apiClient<{ id: string }>("/api/test");
      expect(result).toEqual({ id: "123" });
      const unauthorizedCalls = dispatchSpy.mock.calls.filter(
        ([e]) => e instanceof CustomEvent && e.type === API_UNAUTHORIZED_EVENT,
      );
      expect(unauthorizedCalls).toHaveLength(0);
    });
  });

  describe("on timeout", () => {
    it("aborts via AbortSignal.timeout and rejects with a TRANSIENT ApiClientError", async () => {
      vi.spyOn(global, "fetch").mockRejectedValue(
        new DOMException("The signal timed out", "TimeoutError"),
      );

      let caught: unknown;
      try {
        await apiClient("/api/test", undefined, 5);
      } catch (e) {
        caught = e;
      }

      expect(caught).toBeInstanceOf(ApiClientError);
      const error = caught as ApiClientError;
      expect(error.code).toBe("TRANSIENT");
      expect(error.status).toBeGreaterThanOrEqual(500);
      expect(error.reason).toBe("TIMEOUT");
    });
  });

  describe("with the caller's own signal", () => {
    const hangUntilAborted = () =>
      vi.spyOn(global, "fetch").mockImplementation(
        (_url, options) =>
          new Promise((_resolve, reject) => {
            const signal = options!.signal!;
            const abort = () => reject(signal.reason);
            if (signal.aborted) abort();
            else signal.addEventListener("abort", abort);
          }),
      );

    it.each([
      ["during the request", false],
      ["before the request", true],
    ])("stops when the caller aborts %s", async (_name, isEarly) => {
      hangUntilAborted();
      const controller = new AbortController();
      if (isEarly) controller.abort();

      const request = apiClient("/api/test", { signal: controller.signal });
      controller.abort();

      await expect(request).rejects.toMatchObject({ reason: "NETWORK_ERROR" });
    });

    it("still stops at the time limit", async () => {
      hangUntilAborted();

      await expect(
        apiClient("/api/test", { signal: new AbortController().signal }, 5),
      ).rejects.toMatchObject({ code: "TRANSIENT" });
    });
  });

  describe("on network failure", () => {
    it("normalises a fetch rejection into the same ApiClientError shape as an HTTP failure", async () => {
      server.use(http.get("/api/test", () => HttpResponse.error()));

      let caught: unknown;
      try {
        await apiClient("/api/test");
      } catch (e) {
        caught = e;
      }

      expect(caught).toBeInstanceOf(ApiClientError);
      const error = caught as ApiClientError;
      expect(error.code).toBe("TRANSIENT");
      expect(error.status).toBeGreaterThanOrEqual(500);
      expect(error.reason).toBe("NETWORK_ERROR");
    });
  });
});
