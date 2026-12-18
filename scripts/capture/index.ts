#!/usr/bin/env node
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs, parseEnv } from "node:util";
import { chromium } from "@playwright/test";
import { assertSixPlayerLineup, type GameForCheck } from "./checks.ts";
import { extendCaptureSession, NEW_CAPTURE_LOGIN } from "./session.ts";

const HELP = `Usage: pnpm capture --label <before|after> --game <id> --screen <path>...
  [--set <index>=0] [--out <dir>=.scratch/capture] [--storage-state <path>]
Needs MONGODB_URI (writable on test) and CAPTURE_MONGODB_URI (read-only on test)
in .env.local. Capture extends the saved session to 365 days before the build.
${NEW_CAPTURE_LOGIN}
--screen starts with / and replaces {game} and {set}.
`;

const READY_POLL_MS = 500;
const READY_TIMEOUT_MS = 60_000;
const READY_REQUEST_TIMEOUT_MS = 2_000;
const cleanups: (() => unknown)[] = [];

function readOptions() {
  return parseArgs({
    strict: true,
    options: {
      label: { type: "string" },
      game: { type: "string" },
      screen: { type: "string", multiple: true },
      set: { type: "string", default: "0" },
      out: { type: "string", default: ".scratch/capture" },
      "storage-state": {
        type: "string",
        default: join(homedir(), ".config/volleybro/storage-state.json"),
      },
      help: { type: "boolean", short: "h", default: false },
    },
  }).values;
}
type Options = ReturnType<typeof readOptions>;

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer().once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => done(port));
    });
  });
}

function runNext(args: string[], env: NodeJS.ProcessEnv, log: string) {
  const fd = openSync(log, "a");
  return spawn(process.execPath, ["node_modules/next/dist/bin/next", ...args], {
    env,
    stdio: ["ignore", fd, fd],
  });
}

function tail(log: string) {
  return readFileSync(log, "utf8").split("\n").slice(-25).join("\n");
}

function withoutSensitiveLines(message: string) {
  return message
    .split("\n")
    .filter((line) => !/cookie|mongodb(?:\+srv)?:\/\//i.test(line))
    .join("\n");
}

async function serve(uri: string): Promise<string> {
  const port = await freePort();
  const base = `http://localhost:${port}`;
  const env = {
    ...process.env,
    MONGODB_URI: uri,
    BETTER_AUTH_URL: base,
    NEXT_TELEMETRY_DISABLED: "1",
  };
  const dir = mkdtempSync(join(tmpdir(), "volleybro-capture-"));
  const log = join(dir, "next.log");
  console.log("building this checkout");
  const build = runNext(["build"], env, log);
  if ((await new Promise((done) => build.once("exit", done))) !== 0) {
    throw new Error(`next build failed; last lines:\n${tail(log)}`);
  }
  const server = runNext(["start", "-p", String(port)], env, log);
  cleanups.push(() => server.kill("SIGTERM"));
  const deadline = Date.now() + READY_TIMEOUT_MS;
  for (;;) {
    const hasExited = server.exitCode !== null || server.signalCode !== null;
    if (hasExited || Date.now() > deadline) {
      throw new Error(`next start did not come up; last lines:\n${tail(log)}`);
    }
    try {
      const signal = AbortSignal.timeout(READY_REQUEST_TIMEOUT_MS);
      await fetch(`${base}/`, { redirect: "manual", signal });
      return base;
    } catch {
      await sleep(READY_POLL_MS);
    }
  }
}

function readCaptureUris() {
  const local = existsSync(".env.local")
    ? parseEnv(readFileSync(".env.local", "utf8"))
    : {};
  const { CAPTURE_MONGODB_URI: readOnly, MONGODB_URI: writable } = local;
  if (!readOnly)
    throw new Error("CAPTURE_MONGODB_URI is not set in .env.local");
  if (!writable) throw new Error("MONGODB_URI is not set in .env.local");
  if (readOnly === writable) {
    throw new Error(
      "CAPTURE_MONGODB_URI must be the read-only user, not MONGODB_URI",
    );
  }
  return { readOnly, writable };
}

async function capture(opts: Options) {
  const setIndex = Number(opts.set);
  if (opts.label !== "before" && opts.label !== "after") {
    throw new Error("--label must be before or after\n\n" + HELP);
  }
  if (!opts.game || !opts.screen?.length) {
    throw new Error("--game and at least one --screen are required\n\n" + HELP);
  }
  if (!opts.screen.every((screen) => screen.startsWith("/"))) {
    throw new Error("every --screen must start with /");
  }
  if (!Number.isInteger(setIndex) || setIndex < 0) {
    throw new Error("--set must be a non-negative integer");
  }
  const storageState = opts["storage-state"];
  if (!existsSync(storageState)) {
    throw new Error("storage state file not found; pass --storage-state");
  }
  const { readOnly, writable } = readCaptureUris();
  await extendCaptureSession(writable, storageState);

  const base = await serve(readOnly);
  const browser = await chromium.launch();
  cleanups.push(() => browser.close());
  const context = await browser
    .newContext({
      storageState,
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      reducedMotion: "reduce",
      serviceWorkers: "block",
    })
    .catch(() => {
      throw new Error(`cannot load the storage state at ${storageState}`);
    });
  let aborted = 0;
  cleanups.push(() => console.log(`non-GET /api requests aborted: ${aborted}`));
  await context.route(
    (url) => /^\/api(\/|$)/.test(url.pathname),
    (route) => {
      if (route.request().method() === "GET") return route.continue();
      aborted += 1;
      return route.abort();
    },
  );

  const session = await context.request.get(
    `${base}/api/auth/get-session?disableRefresh=true`,
  );
  const current = session.ok() ? await session.json().catch(() => null) : null;
  if (!current?.session) {
    throw new Error(NEW_CAPTURE_LOGIN);
  }
  const game = await context.request.get(`${base}/api/games/${opts.game}`);
  if (!game.ok()) {
    throw new Error(`reading the game failed with HTTP ${game.status()}`);
  }
  assertSixPlayerLineup((await game.json()) as GameForCheck, setIndex);

  const outDir = resolve(opts.out);
  mkdirSync(outDir, { recursive: true });
  const page = await context.newPage();
  for (const [index, route] of opts.screen.entries()) {
    const screen = route
      .replaceAll("{game}", opts.game)
      .replaceAll("{set}", String(setIndex));
    await page.goto(base + screen, { waitUntil: "networkidle" });
    const landed = new URL(page.url()).pathname;
    if (landed !== screen.split("?")[0]) {
      throw new Error(`${screen} redirected to ${landed}`);
    }
    await page.evaluate(() => document.fonts.ready);
    const slug = screen
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase();
    const number = String(index + 1).padStart(2, "0");
    const name = `${number}-${slug}-${opts.label}.png`;
    await page.screenshot({ path: join(outDir, name), animations: "disabled" });
    console.log(join(outDir, name));
  }
}

try {
  const opts = readOptions();
  if (opts.help) console.log(HELP);
  else await capture(opts);
} catch (error) {
  console.error(withoutSensitiveLines((error as Error).message));
  process.exitCode = 1;
}
for (const cleanup of cleanups.reverse()) await cleanup();
