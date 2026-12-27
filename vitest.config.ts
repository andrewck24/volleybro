import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const resolvePath = (path: string) =>
  fileURLToPath(new URL(path, import.meta.url));

const serverOnlyLibTests = [
  "src/lib/api/__tests__/wrappers.test.ts",
  "src/lib/__tests__/auth-hook.test.ts",
];

export default defineConfig({
  resolve: {
    alias: {
      "@": resolvePath("./src"),
      "@test": resolvePath("./test"),
      "server-only": resolvePath("./test/setup/server-only.ts"),
      "next/font/google": resolvePath("./test/setup/next-font-google.ts"),
    },
  },
  test: {
    globals: true,
    sequence: { hooks: "list" },
    taskTitleValueFormatTruncate: 0,
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.d.ts", "src/types/**/*"],
      reporter: ["clover", "json", "lcov", "text"],
    },
    vmMemoryLimit: "1GB",
    projects: [
      {
        extends: true,
        test: {
          name: "backend",
          environment: "node",
          pool: "vmThreads",
          setupFiles: ["./test/setup/backend.ts"],
          include: [
            "src/{entities,shared,applications,infrastructure,interface,__tests__}/**/*.test.{ts,tsx}",
            "src/app/{api,apple-splash}/**/*.test.{ts,tsx}",
            ...serverOnlyLibTests,
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "frontend",
          environment: "./test/setup/jsdom-environment.ts",
          pool: "vmThreads",
          setupFiles: ["./test/setup/frontend.ts"],
          include: [
            "src/{components,lib,hooks}/**/*.test.{ts,tsx}",
            "src/app/{\\(tabs\\),game}/**/*.test.{ts,tsx}",
          ],
          exclude: serverOnlyLibTests,
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          environment: "node",
          globalSetup: "./test/setup/integration.global.ts",
          setupFiles: ["./test/setup/integration.ts"],
          include: ["test/integration/**/*.itest.ts"],
        },
      },
    ],
  },
});
