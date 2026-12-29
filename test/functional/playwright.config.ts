import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.FUNCTIONAL_BASE_URL;
if (!baseURL || !/^http:\/\/127\.0\.0\.1:[0-9]+$/.test(baseURL))
  throw new Error(
    "Functional tests require a loopback app from the isolated runner",
  );

export default defineConfig({
  testDir: ".",
  testMatch: "*.functional.ts",
  fullyParallel: false,
  retries: 0,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    launchOptions: process.env.FUNCTIONAL_CHROMIUM_PATH
      ? { executablePath: process.env.FUNCTIONAL_CHROMIUM_PATH }
      : {},
    trace: "off",
    screenshot: "off",
    video: "off",
  },
});
