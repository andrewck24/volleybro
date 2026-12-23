import { setImmediate } from "node:timers/promises";
import { renderHook } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import useSWR from "swr";

import { apiClient } from "@/lib/api/api-client";
import { deferred } from "@test/support/gates";
import { server } from "@test/support/msw/server";
import { SwrIsolation } from "@test/support/react/swr-isolation";

describe("Frontend request teardown", () => {
  const errors: unknown[] = [];

  afterAll(() => {
    expect(errors).toEqual([
      expect.objectContaining({ reason: "UNHANDLED_ERROR" }),
    ]);
  });

  it("settles an in-flight SWR request before closing the test environment", async () => {
    const started = deferred();
    const response = deferred();
    const url = "/api/frontend-request-teardown";
    server.use(
      http.get(url, async () => {
        started.release();
        await response.promise;
        await setImmediate();
        return HttpResponse.json(
          { code: "UNEXPECTED", reason: "UNHANDLED_ERROR" },
          { status: 500 },
        );
      }),
    );

    renderHook(
      () =>
        useSWR(url, (key) => apiClient(key), {
          onError: (error: unknown) => errors.push(error),
        }),
      { wrapper: SwrIsolation },
    );

    await started.promise;
  });
});
