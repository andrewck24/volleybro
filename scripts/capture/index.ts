#!/usr/bin/env node
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import {
  assertPairSizes,
  assertSixPlayerLineup,
  readGuardLog,
  type GameForCheck,
} from "./checks.ts";

const GUARD = fileURLToPath(new URL("./mongo-guard.ts", import.meta.url));
const WIDTH = 390;
const HEIGHT = 844;
const SCALE = 2;
const STORAGE_STATE = join(homedir(), ".config/volleybro/storage-state.json");

const HELP = `Usage: pnpm capture --game <id> --screen <path> [--screen <path> ...] [options]

Captures Before (base ref) and After (this checkout) screenshots of the real
app, with every database write made impossible, and refuses to produce a pair
that breaks the rules. Run it from the checkout under review.

Options
  --game <id>          Game to capture. Required.
  --screen <path>      Route to capture, repeatable. {game} and {set} are
                       replaced by the game id and set index. Required.
                       Example: --screen /game/{game}/sets/{set}/entry
  --set <index>        Set whose lineup the screens show. Default 0.
  --base <ref>         Git ref for the Before side. Default origin/main.
  --out <dir>          Output directory. Default .scratch/capture.
  --storage-state <p>  Playwright storage state. Default
                       ~/.config/volleybro/storage-state.json. Only the path
                       is passed to Playwright; the file is never read here.
  --full-page          Capture the whole page instead of the viewport, for
                       both sides.
  -h, --help           Show this help.

Rules enforced (any breach exits non-zero)
  - Both sides are built and served with a MongoDB guard preloaded: reads are
    allowed, the session-refresh write is answered without reaching the
    database, every other command is rejected.
  - The browser aborts every non-GET request to /api/**.
  - The game is read through GET first; the set must have six starters.
  - Both sides use a ${WIDTH}px wide viewport, ${HEIGHT}px high, device scale
    factor ${SCALE}, and the same capture mode; each pair must have equal pixel size.
  - The run ends with: Mongo writes rejected, non-GET requests aborted, and
    non-GET requests that reached the server (must be 0).

Needs MONGODB_URI and the other variables in .env.local. The Before side is
built in a temporary git worktree that is removed afterwards. This checkout's
.next is rebuilt.
`;

type Cleanup = () => void | Promise<void>;
const cleanups: Cleanup[] = [];
async function runCleanups() {
  while (cleanups.length > 0) {
    try {
      await cleanups.pop()?.();
    } catch (error) {
      console.error(
        `cleanup failed: ${withoutCookies((error as Error).message)}`,
      );
    }
  }
}

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => done(port));
    });
  });
}

type Side = {
  name: "before" | "after";
  dir: string;
  log: string;
  port: number;
};

function sideEnv(side: Side, guardLog: string): NodeJS.ProcessEnv {
  return {
    ...process.env,
    NODE_OPTIONS:
      `${process.env.NODE_OPTIONS ?? ""} --import ${JSON.stringify(GUARD)}`.trim(),
    CAPTURE_GUARD_LOG: guardLog,
    BETTER_AUTH_URL: `http://localhost:${side.port}`,
    NEXT_TELEMETRY_DISABLED: "1",
  };
}

function nextBin(side: Side) {
  return join(side.dir, "node_modules/next/dist/bin/next");
}

function tail(file: string): string {
  return readFileSync(file, "utf8").split("\n").slice(-25).join("\n");
}

async function runLogged(
  side: Side,
  args: string[],
  logFile: string,
): Promise<void> {
  const fd = openSync(logFile, "w");
  const child = spawn(process.execPath, [nextBin(side), ...args], {
    cwd: side.dir,
    env: sideEnv(side, logFile.replace(/\.log$/, "-guard.log")),
    stdio: ["ignore", fd, fd],
  });
  const code = await new Promise<number | null>((done) =>
    child.once("exit", done),
  );
  if (code !== 0) {
    throw new Error(
      `next ${args[0]} failed for ${side.name} (exit ${code}); last lines:\n${tail(logFile)}`,
    );
  }
}

async function serve(side: Side, work: string): Promise<void> {
  const logFile = join(work, `${side.name}-server.log`);
  const fd = openSync(logFile, "w");
  const child: ChildProcess = spawn(
    process.execPath,
    [nextBin(side), "start", "-p", String(side.port)],
    { cwd: side.dir, env: sideEnv(side, side.log), stdio: ["ignore", fd, fd] },
  );
  let hasExited = false;
  child.once("exit", () => (hasExited = true));
  cleanups.push(async () => {
    if (hasExited) return;
    child.kill("SIGTERM");
    await new Promise((done) => child.once("exit", done));
  });
  for (let i = 0; i < 120; i += 1) {
    if (hasExited) {
      throw new Error(
        `next start exited for ${side.name}; last lines:\n${tail(logFile)}`,
      );
    }
    try {
      await fetch(`http://localhost:${side.port}/`, { redirect: "manual" });
      return;
    } catch {
      await new Promise((done) => setTimeout(done, 500));
    }
  }
  throw new Error(
    `${side.name} server did not start; last lines:\n${tail(logFile)}`,
  );
}

function git(...args: string[]) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function addBaseWorktree(ref: string, work: string): string {
  const dir = join(work, "base");
  git("worktree", "add", "--detach", dir, ref);
  cleanups.push(() => {
    git("worktree", "remove", "--force", dir);
  });
  copyFileSync(".env.local", join(dir, ".env.local"));
  execFileSync("pnpm", ["install", "--frozen-lockfile", "--prefer-offline"], {
    cwd: dir,
    env: { ...process.env, HUSKY: "0" },
    stdio: "ignore",
  });
  return dir;
}

function slug(screen: string): string {
  return screen
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

type Options = ReturnType<typeof parse>;

function parse(argv: string[]) {
  const { values } = parseArgs({
    args: argv,
    strict: true,
    options: {
      game: { type: "string" },
      screen: { type: "string", multiple: true },
      set: { type: "string", default: "0" },
      base: { type: "string", default: "origin/main" },
      out: { type: "string", default: ".scratch/capture" },
      "storage-state": { type: "string", default: STORAGE_STATE },
      "full-page": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  return values;
}

async function capture(options: Options, work: string, state: RunState) {
  const setIndex = Number(options.set);
  if (!Number.isInteger(setIndex) || setIndex < 0) {
    throw new Error("--set must be a non-negative integer");
  }
  const screens = (options.screen ?? []).map((screen) =>
    screen.replace("{game}", options.game!).replace("{set}", String(setIndex)),
  );
  if (!options.game || screens.length === 0) {
    throw new Error("--game and at least one --screen are required\n\n" + HELP);
  }
  if (!existsSync(options["storage-state"])) {
    throw new Error("storage state file not found; pass --storage-state");
  }
  if (!existsSync(".env.local")) throw new Error(".env.local not found");

  const baseDir = addBaseWorktree(options.base, work);
  const sides: Side[] = [
    {
      name: "before",
      dir: baseDir,
      log: join(work, "before-guard.log"),
      port: await freePort(),
    },
    {
      name: "after",
      dir: process.cwd(),
      log: join(work, "after-guard.log"),
      port: await freePort(),
    },
  ];
  for (const side of sides) {
    console.log(`building ${side.name}`);
    await runLogged(side, ["build"], join(work, `${side.name}-build.log`));
    await serve(side, work);
  }

  const browser = await chromium.launch();
  cleanups.push(() => browser.close());
  const context = await browser
    .newContext({
      storageState: options["storage-state"],
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: SCALE,
      reducedMotion: "reduce",
      serviceWorkers: "block",
    })
    .catch(() => {
      throw new Error("could not open the storage state; check its path");
    });

  await context.route(
    (url) => /^\/api(\/|$)/.test(url.pathname),
    (route) => {
      if (route.request().method() === "GET") return route.continue();
      state.aborted += 1;
      return route.abort();
    },
  );

  const head = sides[1]!;
  const session = await context.request.get(
    `http://localhost:${head.port}/api/auth/get-session`,
  );
  const isSignedIn = session.ok() && (await session.json()) !== null;
  if (!isSignedIn) {
    throw new Error(
      "session expired or invalid: log in again and refresh the storage state",
    );
  }
  let game: GameForCheck | undefined;
  for (const side of sides) {
    const readsBefore = readGuardLog(side.log).reads;
    const response = await context.request.get(
      `http://localhost:${side.port}/api/games/${options.game}`,
    );
    if (!response.ok()) {
      throw new Error(
        `reading the game on ${side.name} failed with HTTP ${response.status()}`,
      );
    }
    const guardLog = readGuardLog(side.log);
    if (!guardLog.isPatched || guardLog.reads <= readsBefore) {
      throw new Error(
        `MongoDB guard did not see the game read on ${side.name}; refusing to continue`,
      );
    }
    game = (await response.json()) as GameForCheck;
  }
  assertSixPlayerLineup(game!, setIndex);

  const outDir = resolve(options.out);
  mkdirSync(outDir, { recursive: true });
  const pairs: { name: string; before: Buffer; after: Buffer }[] = [];

  const page = await context.newPage();
  for (const [index, screen] of screens.entries()) {
    const name = `${String(index + 1).padStart(2, "0")}-${slug(screen)}`;
    const shots: Buffer[] = [];
    for (const side of sides) {
      await page.goto(`http://localhost:${side.port}${screen}`, {
        waitUntil: "networkidle",
      });
      if (new URL(page.url()).pathname !== screen.split("?")[0]) {
        throw new Error(
          `${side.name} ${screen} redirected to ${new URL(page.url()).pathname}`,
        );
      }
      await page.evaluate(() => document.fonts.ready);
      const file = join(outDir, `${name}-${side.name}.png`);
      shots.push(
        await page.screenshot({
          path: file,
          fullPage: options["full-page"],
          animations: "disabled",
        }),
      );
      state.files.push(file);
    }
    pairs.push({ name, before: shots[0]!, after: shots[1]! });
  }
  await browser.close();
  assertPairSizes(pairs);
}

async function main() {
  const options = parse(process.argv.slice(2));
  if (options.help) {
    console.log(HELP);
    return;
  }
  const work = mkdtempSync(join(tmpdir(), "volleybro-capture-"));
  const state: RunState = { aborted: 0, files: [] };
  cleanups.push(() => rmSync(work, { recursive: true, force: true }));
  cleanups.push(() => report(options, work, state));
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(
      signal,
      () => void runCleanups().then(() => process.exit(130)),
    );
  }
  try {
    await capture(options, work, state);
  } catch (error) {
    state.failure = error as Error;
  }
  await runCleanups();
}

function withoutCookies(message: string): string {
  return message
    .split("\n")
    .filter((line) => !/cookie/i.test(line))
    .join("\n");
}

type RunState = { aborted: number; files: string[]; failure?: Error };

function report(options: Options, work: string, state: RunState) {
  const guards = readdirSync(work)
    .filter((file) => file.endsWith("guard.log"))
    .map((file) => readGuardLog(join(work, file)));
  const total = (key: "rejected" | "refreshed" | "nonGet") =>
    guards.reduce((sum, guard) => sum + guard[key], 0);
  if (state.failure) console.error(withoutCookies(state.failure.message));
  console.log(
    `Mongo writes rejected: ${total("rejected")} | non-GET requests aborted: ${state.aborted} | non-GET requests that reached the server: ${total("nonGet")}`,
  );
  console.log(
    `Session refreshes answered locally: ${total("refreshed")} | base ${options.base}`,
  );
  if (!state.failure) console.log(state.files.join("\n"));
  const isOk = !state.failure && total("nonGet") === 0;
  process.exitCode = isOk ? 0 : 1;
}

await main();
