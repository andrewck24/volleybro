import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ sameOrigin, url: { pathname } }) =>
        sameOrigin &&
        (pathname === "/api/users" ||
          /^\/api\/users\/[^/]+\/players$/.test(pathname) ||
          /^\/api\/teams\/[^/]+(?:\/players)?$/.test(pathname)),
      handler: new NetworkOnly({ fetchOptions: { cache: "no-store" } }),
      method: "GET",
    },
    ...defaultCache,
  ],
});

serwist.addEventListeners();
