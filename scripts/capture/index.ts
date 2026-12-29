#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs, parseEnv } from "node:util";
import { chromium } from "@playwright/test";
import { assertSixPlayerLineup, type GameForCheck } from "./checks.ts";
import {
  publishRefusal,
  imageRefusal,
  comparisonPage,
  SIZE_NAMES,
  SIZES,
  type CaptureRun,
  type ScreenPair,
  type SizedScreen,
  type SizeName,
  type StandardScreen,
} from "./publish.ts";

const CAPTURE_DB_PERMISSIONS = "read@test and readWrite@test.sessions";
const HELP = `Usage: pnpm artifact visual-diff capture <before|after> --game <id> --screen <path>...
  [--set <index>=0] [--out <dir>=.scratch/capture] [--storage-state <path>]
       pnpm artifact visual-diff publish <PR> [--out <dir>=.scratch/capture]
--publish puts the before and after runs in --out on the open PR as one artifact;
it does not capture, build or sign in.
Capturing needs CAPTURE_MONGODB_URI in .env.local with ${CAPTURE_DB_PERMISSIONS}.
Saved sessions expire after 7 days without renewal.
--screen starts with / and replaces {game} and {set}.
Every screen is captured at ${Object.values(SIZES)
  .map(({ width, height }) => `${width}x${height}`)
  .join(" and ")}.
`;

const READY_POLL_MS = 500;
const READY_TIMEOUT_MS = 60_000;
const READY_REQUEST_TIMEOUT_MS = 2_000;
const ARTIFACT_NAME = "Visual Diff";
const cleanups: (() => unknown)[] = [];

function readOptions(args: string[]) {
  return parseArgs({
    args,
    strict: true,
    options: {
      label: { type: "string" },
      game: { type: "string" },
      screen: { type: "string", multiple: true },
      set: { type: "string", default: "0" },
      out: { type: "string", default: ".scratch/capture" },
      publish: { type: "string" },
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

const mentionsCookie = (line: string) => /cookie/i.test(line);

function withoutCookieLines(message: string) {
  return message
    .split("\n")
    .filter((line) => !mentionsCookie(line))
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
  assertCleanTree();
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

function readCaptureUri() {
  const local = existsSync(".env.local")
    ? parseEnv(readFileSync(".env.local", "utf8"))
    : {};
  const uri = local.CAPTURE_MONGODB_URI;
  if (!uri) throw new Error("CAPTURE_MONGODB_URI is not set in .env.local");
  if (uri === local.MONGODB_URI) {
    throw new Error(
      `CAPTURE_MONGODB_URI must use a separate capture user with ${CAPTURE_DB_PERMISSIONS}`,
    );
  }
  return uri;
}

const runFile = (outDir: string, label: string) =>
  join(outDir, `${label}.json`);

function readRun(outDir: string, label: string): CaptureRun | null {
  const file = runFile(outDir, label);
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
}

const localHead = () =>
  execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();

function assertCleanTree() {
  const changes = execFileSync(
    "git",
    ["status", "--porcelain", "-uall", "--ignore-submodules=none"],
    { encoding: "utf8" },
  );
  if (changes) {
    throw new Error(
      "Capture requires a clean working tree: commit or stash changes (including untracked files), then retry.",
    );
  }
}

function publish(number: string, out: string) {
  if (!/^[1-9]\d*$/.test(number)) {
    throw new Error("--publish takes a PR number\n\n" + HELP);
  }
  const outDir = resolve(out);
  const endpoint = `repos/{owner}/{repo}/pulls/${number}`;
  const pull = JSON.parse(
    execFileSync("gh", ["api", endpoint], { encoding: "utf8" }),
  ) as { state: string; title: string; head: { sha: string } };
  const before = readRun(outDir, "before");
  const after = readRun(outDir, "after");
  const head = localHead();
  const refusal = publishRefusal({
    before,
    after,
    localHead: head,
    pull: { state: pull.state, headSha: pull.head.sha },
  });
  if (refusal || !before || !after) {
    throw new Error(`not published: ${refusal}`);
  }
  const png = (file: string) => readFileSync(join(outDir, file));
  const read = ({ images }: StandardScreen) => ({
    mobile: png(images.mobile),
    desktop: png(images.desktop),
  });
  const pairs = after.screens.map((screen, index): ScreenPair => {
    const { route } = screen;
    const previous = before.screens[index]!;
    if (screen.size) {
      return {
        route,
        size: screen.size,
        before: png((previous as SizedScreen).image),
        after: png(screen.image),
      };
    }
    return {
      route,
      before: read(previous as StandardScreen),
      after: read(screen),
    };
  });
  const misshapen = imageRefusal(pairs);
  if (misshapen) throw new Error(`not published: ${misshapen}`);
  const body = comparisonPage(
    pairs,
    { before: before.commit, after: after.commit },
    pull.title,
  );
  execFileSync(
    "gh",
    [
      "api",
      "--method",
      "PUT",
      `${endpoint}/artifacts/${encodeURIComponent(ARTIFACT_NAME)}`,
      "--input",
      "-",
    ],
    {
      input: JSON.stringify({ type: "embedded_html", commit_oid: head, body }),
      stdio: ["pipe", "ignore", "inherit"],
    },
  );
  console.log(
    `published ${ARTIFACT_NAME} with ${after.screens.length} screens on PR ${number}`,
  );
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
  const outDir = resolve(opts.out);
  rmSync(runFile(outDir, opts.label), { force: true });
  const run: CaptureRun = { commit: localHead(), screens: [] };
  assertCleanTree();
  const storageState = opts["storage-state"];
  if (!existsSync(storageState)) {
    throw new Error("storage state file not found; pass --storage-state");
  }
  const uri = readCaptureUri();

  const base = await serve(uri);
  const browser = await chromium.launch();
  cleanups.push(() => browser.close());
  const context = await browser
    .newContext({
      storageState,
      viewport: SIZES.mobile,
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

  const session = await context.request.get(`${base}/api/auth/get-session`);
  if (!session.ok()) {
    throw new Error(
      `Session check failed with HTTP ${session.status()}. Capture needs ${CAPTURE_DB_PERMISSIONS}.`,
    );
  }
  const current: { session?: object } | null = await session.json();
  if (!current?.session) {
    throw new Error(
      "Saved session unavailable. Log in again and save a new storage state.",
    );
  }
  const game = await context.request.get(`${base}/api/games/${opts.game}`);
  if (!game.ok()) {
    throw new Error(`reading the game failed with HTTP ${game.status()}`);
  }
  assertSixPlayerLineup((await game.json()) as GameForCheck, setIndex);

  mkdirSync(outDir, { recursive: true });
  const page = await context.newPage();
  for (const [index, route] of opts.screen.entries()) {
    const screen = route
      .replaceAll("{game}", opts.game)
      .replaceAll("{set}", String(setIndex));
    const slug = screen
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase();
    const number = String(index + 1).padStart(2, "0");
    const images = {} as Record<SizeName, string>;
    for (const size of SIZE_NAMES) {
      await page.setViewportSize(SIZES[size]);
      await page.goto(base + screen, { waitUntil: "networkidle" });
      const landed = new URL(page.url()).pathname;
      if (landed !== screen.split("?")[0]) {
        throw new Error(`${screen} redirected to ${landed}`);
      }
      await page.evaluate(() => document.fonts.ready);
      images[size] = `${number}-${slug}-${size}-${opts.label}.png`;
      const path = join(outDir, images[size]);
      await page.screenshot({ path, animations: "disabled" });
      console.log(path);
    }
    run.screens.push({ route: screen, images });
  }
  writeFileSync(runFile(outDir, opts.label), JSON.stringify(run, null, 2));
}

export async function visualDiff(args: string[]) {
  try {
    const opts = readOptions(args);
    if (opts.help) console.log(HELP);
    else if (opts.publish !== undefined) publish(opts.publish, opts.out);
    else await capture(opts);
  } catch (error) {
    console.error(withoutCookieLines((error as Error).message));
    process.exitCode = 1;
  }
  for (const cleanup of cleanups.reverse()) await cleanup();
}
