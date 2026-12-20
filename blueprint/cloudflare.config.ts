import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "volleybro-blueprint",
    assets: { notFoundHandling: "404-page" },
    compatibilityDate: "2026-10-13",
  },
});
