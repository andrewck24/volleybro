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

const startWorker = ({ deleting = Promise.resolve() } = {}) => {
  const stored = new Map<string, Response>();
  const pathOf = (request: Request) => new URL(request.url).pathname;
  class WorkerEvent {
    waitUntil() {}
  }
  vi.stubGlobal("ExtendableEvent", WorkerEvent);
  vi.stubGlobal("FetchEvent", class {});
  vi.stubGlobal("caches", {
    open: async () => ({
      put: async (request: Request, response: Response) => {
        stored.set(pathOf(request), response);
      },
    }),
    match: async (request: Request) => stored.get(pathOf(request))?.clone(),
    delete: async () => {
      stored.clear();
      await deleting;
      return true;
    },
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
    const [response, done] = (route!.handler as Strategy).handleAll({
      ...options,
      event: new WorkerEvent() as unknown as ExtendableEvent,
    });
    const answered = response.catch(() => undefined);
    return done.catch(() => {}).then(() => answered);
  };

  return { send, written: () => [...stored.keys()] };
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

      expect(written()).toEqual([]);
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

      expect(written()).toEqual([]);
    },
  );

  it("keeps answers requested after a failed sign-out", async () => {
    const { send, written } = startWorker();
    server.use(http.post("/api/auth/sign-out", () => HttpResponse.error()));

    await send("/api/auth/sign-out", "POST");
    await send("/api/users");

    expect(written()).toEqual(["/api/users"]);
  });

  it("gives a new sign-in none of the answers another tab cached before the callback", async () => {
    const { send } = startWorker();
    answer("/api/auth/sign-in/social");
    answer("/api/auth/callback/google");
    await send("/api/auth/sign-in/social", "POST");
    await send("/api/users");

    await send("/api/auth/callback/google");
    server.use(http.get("/api/users", () => HttpResponse.error()));

    expect(await send("/api/users")).toBeUndefined();
  });

  it("holds the callback answer until the cache is deleted and stores nothing that arrives meanwhile", async () => {
    const deleting = deferred();
    const { send, written } = startWorker({ deleting: deleting.promise });
    const late = holdAnswer("/api/users");
    answer("/api/auth/callback/google");
    const request = send("/api/users");
    await late.arrived;
    let isAnswered = false;
    const callback = send("/api/auth/callback/google").then(() => {
      isAnswered = true;
    });

    late.release();
    await request;

    expect(isAnswered).toBe(false);
    expect(written()).toEqual([]);
    deleting.release();
    await callback;
  });

  it("keeps the cached answer through a failed sign-out", async () => {
    const { send } = startWorker();
    await send("/api/users");
    server.use(
      http.post("/api/auth/sign-out", () => HttpResponse.error()),
      http.get("/api/users", () => HttpResponse.error()),
    );

    await send("/api/auth/sign-out", "POST");

    expect((await send("/api/users"))?.status).toBe(200);
  });

  it("still keeps no refused answer", async () => {
    const { send, written } = startWorker();
    answer("/api/users", 401);

    await send("/api/users");

    expect(written()).toEqual([]);
  });
});
