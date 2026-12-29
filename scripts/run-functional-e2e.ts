import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import {
  createFixture,
  createFixtureAuth,
} from "../test/functional/session-fixture.ts";

async function freePort() {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("No loopback port");
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return address.port;
}

function waitForExit(child: ChildProcess) {
  return new Promise<number>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => resolve(code ?? 1));
  });
}

async function waitForReady(child: ChildProcess, baseURL: string) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("Next server exited");
    try {
      const result = await fetch(`${baseURL}/api/auth/get-session`, {
        signal: AbortSignal.timeout(5_000),
      });
      if (result.ok && (await result.json()) === null) return;
    } catch {}
    await delay(500);
  }
  throw new Error("Isolated app did not respond with an anonymous session");
}

async function main() {
  const started = Date.now();
  for (const file of [
    ".env",
    ".env.local",
    ".env.development",
    ".env.development.local",
  ]) {
    if (existsSync(file))
      throw new Error(
        "Run functional tests from an isolated checkout without env files",
      );
  }
  const mongo = await MongoMemoryReplSet.create({
    replSet: { count: 1, ip: "127.0.0.1" },
    instanceOpts: [{ launchTimeout: 60_000 }],
  });
  const mongoUri = mongo.getUri(`functional-${randomUUID()}`);
  const client = new MongoClient(mongoUri);
  let next: ChildProcess | undefined;
  try {
    await client.connect();
    const port = await freePort();
    const baseURL = `http://127.0.0.1:${port}`;
    const secret = randomBytes(32).toString("base64url");
    const auth = createFixtureAuth(client.db(), baseURL, secret);
    const [owner, outsider] = await Promise.all([
      createFixture(auth, "owner@example.invalid", "Synthetic owner"),
      createFixture(auth, "outsider@example.invalid", "Synthetic outsider"),
    ]);

    const env = Object.fromEntries(
      [
        "PATH",
        "HOME",
        "TMPDIR",
        "LANG",
        "TZ",
        "PLAYWRIGHT_BROWSERS_PATH",
        "FUNCTIONAL_CHROMIUM_PATH",
      ].flatMap((key) =>
        process.env[key] === undefined ? [] : [[key, process.env[key]]],
      ),
    );
    const appEnv: NodeJS.ProcessEnv = {
      ...env,
      NODE_ENV: "development",
      NEXT_TELEMETRY_DISABLED: "1",
      MONGODB_URI: mongoUri,
      BETTER_AUTH_URL: baseURL,
      BETTER_AUTH_SECRET: secret,
      AUTH_GOOGLE_ID: "functional-tests-no-oauth",
      AUTH_GOOGLE_SECRET: "functional-tests-no-oauth",
    };
    next = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "dev",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
      ],
      { env: appEnv, stdio: "inherit" },
    );
    await waitForReady(next, baseURL);
    const browser = spawn(
      process.execPath,
      [
        "node_modules/@playwright/test/cli.js",
        "test",
        "--config",
        "test/functional/playwright.config.ts",
      ],
      {
        env: {
          ...env,
          NODE_ENV: "test",
          FUNCTIONAL_BASE_URL: baseURL,
          FUNCTIONAL_OWNER: JSON.stringify(owner),
          FUNCTIONAL_OUTSIDER: JSON.stringify(outsider),
        },
        stdio: "inherit",
      },
    );
    process.exitCode = await waitForExit(browser);
    console.log(`Functional suite total wall time: ${Date.now() - started} ms`);
  } finally {
    if (next && next.exitCode === null) {
      const exited = waitForExit(next);
      next.kill("SIGTERM");
      await Promise.race([
        exited,
        delay(5_000).then(() => next?.kill("SIGKILL")),
      ]);
    }
    await client.close();
    await mongo.stop();
  }
}

await main();
