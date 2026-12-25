import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

const nodeTests = [
  "build/cf-deploy-args.test.ts",
  "build/production-guard.test.ts",
];

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    globals: true,
    sequence: { hooks: "list" },
    setupFiles: ["./test/setup.ts"],
    projects: [
      {
        extends: true,
        test: { name: "node", environment: "node", include: nodeTests },
      },
      {
        extends: true,
        test: {
          name: "jsdom",
          environment: "jsdom",
          include: ["**/*.test.{ts,tsx}"],
          exclude: [...configDefaults.exclude, ...nodeTests],
        },
      },
    ],
  },
});
