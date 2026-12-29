import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { createWriteStream, mkdirSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import {
  createFixture,
  createFixtureAuth,
} from "../test/signed-in/session-fixture.ts";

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
  throw new Error("The app did not answer with an anonymous session");
}

const LOG_DIR = "test-results/signed-in";

async function main() {
  const envFile = readdirSync(".").find(
    (name) => name.startsWith(".env") && name !== ".env.example",
  );
  if (envFile)
    throw new Error(`Run from a checkout without env files: found ${envFile}`);
  rmSync(LOG_DIR, { recursive: true, force: true });
  const mongo = await MongoMemoryReplSet.create({
    replSet: { count: 1, ip: "127.0.0.1" },
    instanceOpts: [{ launchTimeout: 60_000 }],
  });
  const mongoUri = mongo.getUri(`signed-in-${randomUUID()}`);
  const client = new MongoClient(mongoUri);
  let server: ChildProcess | undefined;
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
      ["PATH", "HOME", "TMPDIR", "PLAYWRIGHT_BROWSERS_PATH"].flatMap((key) =>
        process.env[key] === undefined ? [] : [[key, process.env[key]]],
      ),
    );
    const appEnv: NodeJS.ProcessEnv = {
      ...env,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      MONGODB_URI: mongoUri,
      BETTER_AUTH_URL: baseURL,
      BETTER_AUTH_SECRET: secret,
      AUTH_GOOGLE_ID: "signed-in-tests-no-oauth",
      AUTH_GOOGLE_SECRET: "signed-in-tests-no-oauth",
    };
    const nextBin = "node_modules/next/dist/bin/next";
    const build = spawn(process.execPath, [nextBin, "build"], {
      env: appEnv,
      stdio: "inherit",
    });
    if ((await waitForExit(build)) !== 0) throw new Error("next build failed");

    server = spawn(
      process.execPath,
      [nextBin, "start", "--hostname", "127.0.0.1", "--port", String(port)],
      { env: appEnv, stdio: ["ignore", "pipe", "pipe"] },
    );
    mkdirSync(LOG_DIR, { recursive: true });
    const log = createWriteStream(`${LOG_DIR}/server.log`);
    for (const output of [server.stdout, server.stderr]) {
      output?.pipe(log, { end: false });
      output?.pipe(process.stdout, { end: false });
    }
    await waitForReady(server, baseURL);
    const browser = spawn(
      process.execPath,
      [
        "node_modules/@playwright/test/cli.js",
        "test",
        "--config",
        "test/signed-in/playwright.config.ts",
      ],
      {
        env: {
          ...env,
          NODE_ENV: "test",
          SIGNED_IN_BASE_URL: baseURL,
          SIGNED_IN_OWNER: JSON.stringify(owner),
          SIGNED_IN_OUTSIDER: JSON.stringify(outsider),
        },
        stdio: "inherit",
      },
    );
    process.exitCode = await waitForExit(browser);
  } finally {
    if (server && server.exitCode === null) {
      const exited = waitForExit(server);
      server.kill("SIGTERM");
      await Promise.race([
        exited,
        delay(5_000, undefined, { ref: false }).then(() =>
          server?.kill("SIGKILL"),
        ),
      ]);
    }
    await client.close();
    await mongo.stop();
  }
}

await main();
