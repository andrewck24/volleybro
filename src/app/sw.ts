import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { Serwist } from "serwist";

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
  runtimeCaching: defaultCache,
});

self.addEventListener("install", (event) => {
  const request = new Request(new URL("/", self.location.origin), {
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  const warmPublicShell = serwist.handleRequest({ request, event });
  event.waitUntil(Promise.resolve(warmPublicShell).catch(() => undefined));
});

serwist.addEventListeners();
