import { defineConfig } from "cf/config";

export default defineConfig(({ isPreview }) => {
  const { WORKERS_CI, WORKERS_CI_BRANCH } = process.env;
  if (!isPreview && WORKERS_CI && WORKERS_CI_BRANCH !== "main")
    throw new Error("Only a build of main may deploy production.");

  return {
    worker: {
      name: "volleybro-blueprint",
      assets: { notFoundHandling: "404-page" },
      compatibilityDate: "2026-10-13",
    },
  };
});
