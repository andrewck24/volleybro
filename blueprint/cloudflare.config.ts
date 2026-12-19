import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "volleybro-blueprint",
    compatibilityDate: "2026-10-13",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "@astrojs/cloudflare/entrypoints/server",
    env: {
      ASSETS: bindings.assets(),
      BLUEPRINT_DB: bindings.d1({
        name: "volleybro-blueprint",
        id: "079d5cc7-4d2f-4fcd-809f-ea1a62af546a",
      }),
      BLUEPRINT_PAGES: bindings.r2({ name: "volleybro-blueprint-pages" }),
      BLUEPRINT_MEDIA: bindings.r2({ name: "volleybro-blueprint-media" }),
      SESSION: bindings.kv({ id: "feb7bba7c7384d76b8a845ccdb9e7796" }),
    },
  },
});
