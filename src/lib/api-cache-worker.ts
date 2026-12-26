import { API_CACHE_NAME, clearApiCache } from "@/lib/api-cache";
import {
  NetworkFirst,
  NetworkOnly,
  type RuntimeCaching,
  type SerwistPlugin,
} from "serwist";

const ACCOUNT_CHANGE_PATH = /^\/api\/auth\/(sign-in\/|sign-out$|callback\/)/;
const SIGN_IN_CALLBACK_PATH = /^\/api\/auth\/callback\//;
const AUTH_READ_TIMEOUT_SECONDS = 10;
const ACCOUNT_CHANGE_METHODS = ["GET", "POST"] as const;

export const guardAccountChanges = (
  runtimeCaching: RuntimeCaching[],
): RuntimeCaching[] => {
  const apiStrategy = runtimeCaching
    .map(({ handler }) => handler)
    .find(
      (handler) =>
        handler instanceof NetworkFirst && handler.cacheName === API_CACHE_NAME,
    );
  if (!(apiStrategy instanceof NetworkFirst)) return runtimeCaching;

  let accountChanges = 0;
  const countAccountChange = async () => {
    accountChanges += 1;
  };
  const accountChangeCounter: SerwistPlugin = {
    handlerWillStart: countAccountChange,
    handlerWillRespond: async ({ request, response }) => {
      if (SIGN_IN_CALLBACK_PATH.test(new URL(request.url).pathname)) {
        await countAccountChange();
        await clearApiCache();
      }
      return response;
    },
    handlerDidRespond: countAccountChange,
  };
  apiStrategy.plugins.push({
    handlerWillStart: async ({ state }) => {
      if (state) state.startedAt = accountChanges;
    },
    cacheWillUpdate: async ({ response, state }) =>
      state?.startedAt === accountChanges ? response : null,
  });

  return [
    ...ACCOUNT_CHANGE_METHODS.map((method) => ({
      matcher: ({ sameOrigin, url }: { sameOrigin: boolean; url: URL }) =>
        sameOrigin && ACCOUNT_CHANGE_PATH.test(url.pathname),
      method,
      handler: new NetworkOnly({
        plugins: [accountChangeCounter],
        ...(method === "GET" && {
          networkTimeoutSeconds: AUTH_READ_TIMEOUT_SECONDS,
        }),
      }),
    })),
    ...runtimeCaching,
  ];
};
