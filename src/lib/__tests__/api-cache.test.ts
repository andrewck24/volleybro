import { API_CACHE_NAME } from "@/lib/api-cache";
import { NetworkFirst, type RouteMatchCallbackOptions } from "serwist";

afterEach(() => vi.unstubAllEnvs());

describe("API_CACHE_NAME", () => {
  it("names the cache the service worker stores API answers in", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { defaultCache } = await import("@serwist/turbopack/worker");
    const url = new URL("/api/users", location.origin);

    const route = defaultCache.find(
      ({ matcher }) =>
        typeof matcher === "function" &&
        matcher({
          url,
          sameOrigin: true,
          request: new Request(url),
        } as RouteMatchCallbackOptions),
    );

    expect(route?.handler).toBeInstanceOf(NetworkFirst);
    expect((route?.handler as NetworkFirst).cacheName).toContain(
      API_CACHE_NAME,
    );
  });
});
