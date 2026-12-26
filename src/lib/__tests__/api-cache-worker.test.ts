import { API_CACHE_NAME } from "@/lib/api-cache";
import { guardAccountChanges } from "@/lib/api-cache-worker";
import { deferred } from "@test/support/gates";
import { server } from "@test/support/msw/server";
import { http, HttpResponse } from "msw";
import {
  NetworkFirst,
  type RouteMatchCallbackOptions,
  type Strategy,
} from "serwist";

const startWorker = () => {
  const written: string[] = [];
  vi.stubGlobal("FetchEvent", class {});
  class WorkerEvent {
    waitUntil() {}
  }
  vi.stubGlobal("ExtendableEvent", WorkerEvent);
  vi.stubGlobal("caches", {
    open: async () => ({
      put: async (request: Request) => {
        written.push(new URL(request.url).pathname);
      },
    }),
  });
  const routes = guardAccountChanges([
    {
      matcher: ({ url }) => url.pathname.startsWith("/api/"),
      method: "GET",
      handler: new NetworkFirst({ cacheName: API_CACHE_NAME }),
    },
  ]);

  const send = (path: string, method: "GET" | "POST" = "GET") => {
    const url = new URL(path, location.origin);
    const request = new Request(url, { method });
    const options = { url, request, sameOrigin: true };
    const route = routes.find(
      (entry) =>
        (entry.method ?? "GET") === method &&
        typeof entry.matcher === "function" &&
        entry.matcher(options as RouteMatchCallbackOptions),
    );
    const [, done] = (route!.handler as Strategy).handleAll({
      ...options,
      event: new WorkerEvent() as unknown as ExtendableEvent,
    });
    return done.catch(() => {});
  };

  return { send, written };
};

const holdAnswer = (path: string, status = 200) => {
  const gate = deferred();
  const arrived = deferred();
  server.use(
    http.all(path, async () => {
      arrived.release();
      await gate.promise;
      return HttpResponse.json({}, { status });
    }),
  );
  return { arrived: arrived.promise, release: gate.release };
};

const answer = (path: string, status = 200) =>
  server.use(http.all(path, () => HttpResponse.json({}, { status })));

afterEach(() => vi.unstubAllGlobals());

describe("API answers kept by the service worker", () => {
  beforeEach(() => answer("/api/users"));

  it.each([
    ["sign-out", "/api/auth/sign-out", "POST"],
    ["sign-in", "/api/auth/sign-in/social", "POST"],
    ["OAuth callback", "/api/auth/callback/google", "GET"],
  ] as const)(
    "drops an answer still running at a %s",
    async (_, path, method) => {
      const { send, written } = startWorker();
      const late = holdAnswer("/api/users");
      answer(path);
      const request = send("/api/users");
      await late.arrived;

      await send(path, method);
      late.release();
      await request;

      expect(written).toEqual([]);
    },
  );

  it.each([200, 503])(
    "drops an answer requested while a sign-out answering %i was running",
    async (status) => {
      const { send, written } = startWorker();
      const signOut = holdAnswer("/api/auth/sign-out", status);
      const late = holdAnswer("/api/users");
      const signingOut = send("/api/auth/sign-out", "POST");
      await signOut.arrived;
      const request = send("/api/users");
      await late.arrived;

      signOut.release();
      await signingOut;
      late.release();
      await request;

      expect(written).toEqual([]);
    },
  );

  it("keeps answers requested after a failed sign-out", async () => {
    const { send, written } = startWorker();
    server.use(http.post("/api/auth/sign-out", () => HttpResponse.error()));

    await send("/api/auth/sign-out", "POST");
    await send("/api/users");

    expect(written).toEqual(["/api/users"]);
  });

  it("still keeps no refused answer", async () => {
    const { send, written } = startWorker();
    answer("/api/users", 401);

    await send("/api/users");

    expect(written).toEqual([]);
  });
});
