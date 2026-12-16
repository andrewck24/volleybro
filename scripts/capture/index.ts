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

const HELP = `Usage: pnpm capture --label <before|after> --game <id> --screen <path>...
  [--set <index>=0] [--out <dir>=.scratch/capture] [--storage-state <path>]

Builds and serves this checkout against CAPTURE_MONGODB_URI (a read-only user
on the test database, set in .env.local) and saves 390x844 @2x screenshots.
Run on main with --label before and on the branch with --label after.
--screen is repeatable; {game} and {set} are replaced. Non-GET /api requests
are aborted, and set --set must have six starters.
`;

const { values: opts } = parseArgs({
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
});

const cleanups: (() => unknown)[] = [];

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer().once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => done(port));
    });
  });
}

function next(args: string[], env: NodeJS.ProcessEnv, log: string) {
  const fd = openSync(log, "a");
  return spawn(process.execPath, ["node_modules/next/dist/bin/next", ...args], {
    env,
    stdio: ["ignore", fd, fd],
  });
}

function tail(log: string) {
  return readFileSync(log, "utf8").split("\n").slice(-25).join("\n");
}

async function serve(uri: string): Promise<string> {
  const port = await freePort();
  const env = {
    ...process.env,
    MONGODB_URI: uri,
    BETTER_AUTH_URL: `http://localhost:${port}`,
    NEXT_TELEMETRY_DISABLED: "1",
  };
  const dir = mkdtempSync(join(tmpdir(), "volleybro-capture-"));
  const log = join(dir, "next.log");
  console.log("building this checkout");
  const build = next(["build"], env, log);
  if ((await new Promise((done) => build.once("exit", done))) !== 0) {
    throw new Error(`next build failed; last lines:\n${tail(log)}`);
  }
  const server = next(["start", "-p", String(port)], env, log);
  cleanups.push(() => server.kill("SIGTERM"));
  for (let attempt = 0; ; attempt += 1) {
    if (server.exitCode !== null || attempt === 120) {
      throw new Error(`next start did not come up; last lines:\n${tail(log)}`);
    }
    try {
      await fetch(`http://localhost:${port}/`, { redirect: "manual" });
      return `http://localhost:${port}`;
    } catch {
      await sleep(500);
    }
  }
}

async function capture() {
  const setIndex = Number(opts.set);
  if (opts.label !== "before" && opts.label !== "after") {
    throw new Error("--label must be before or after\n\n" + HELP);
  }
  if (!opts.game || !opts.screen?.length) {
    throw new Error("--game and at least one --screen are required\n\n" + HELP);
  }
  if (!Number.isInteger(setIndex) || setIndex < 0) {
    throw new Error("--set must be a non-negative integer");
  }
  if (!existsSync(opts["storage-state"])) {
    throw new Error("storage state file not found; pass --storage-state");
  }
  const local = existsSync(".env.local")
    ? parseEnv(readFileSync(".env.local", "utf8"))
    : {};
  const uri = local.CAPTURE_MONGODB_URI;
  if (!uri) throw new Error("CAPTURE_MONGODB_URI is not set in .env.local");
  if (uri === local.MONGODB_URI) {
    throw new Error(
      "CAPTURE_MONGODB_URI must be the read-only user, not MONGODB_URI",
    );
  }

  const base = await serve(uri);
  const browser = await chromium.launch();
  cleanups.push(() => browser.close());
  const context = await browser.newContext({
    storageState: opts["storage-state"],
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  let aborted = 0;
  await context.route(
    (url) => /^\/api(\/|$)/.test(url.pathname),
    (route) => {
      if (route.request().method() === "GET") return route.continue();
      aborted += 1;
      return route.abort();
    },
  );

  const session = await context.request.get(`${base}/api/auth/get-session`);
  if (!session.ok() || (await session.json()) === null) {
    throw new Error(
      "session expired or invalid: log in again and refresh the storage state",
    );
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
  console.log(`non-GET /api requests aborted: ${aborted}`);
}

if (opts.help) {
  console.log(HELP);
} else {
  try {
    await capture();
  } catch (error) {
    // Playwright errors can quote the session cookie.
    const message = (error as Error).message;
    const lines = message.split("\n").filter((l) => !/cookie/i.test(l));
    console.error(lines.join("\n"));
    process.exitCode = 1;
  }
  for (const cleanup of cleanups.reverse()) await cleanup();
}
