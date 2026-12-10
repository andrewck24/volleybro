#!/usr/bin/env node
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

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

export function pngSize(png: Buffer): { width: number; height: number } {
  if (png.length < 24 || png.toString("latin1", 1, 4) !== "PNG") {
    throw new Error("not a PNG image");
  }
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

export function assertPairSizes(
  pairs: { name: string; before: Buffer; after: Buffer }[],
): void {
  const mismatches = pairs.flatMap(({ name, before, after }) => {
    const a = pngSize(before);
    const b = pngSize(after);
    return a.width === b.width && a.height === b.height
      ? []
      : [
          `${name}: ${a.width}x${a.height} before, ${b.width}x${b.height} after`,
        ];
  });
  if (mismatches.length > 0) {
    throw new Error(
      `Before/After images differ in pixel size:\n  ${mismatches.join("\n  ")}`,
    );
  }
}

type LineupSlot = { id: string | null };
type GameForCheck = {
  sets?: { lineups?: { home?: { starting?: LineupSlot[] } } }[];
};

export function assertSixPlayerLineup(
  game: GameForCheck,
  setIndex: number,
): void {
  const starting = game.sets?.[setIndex]?.lineups?.home?.starting;
  if (!starting) throw new Error(`Game has no set ${setIndex} lineup`);
  const players = starting.filter((slot) => slot.id != null).length;
  if (players !== 6) {
    throw new Error(
      `Set ${setIndex} has ${players} starting players, expected 6`,
    );
  }
}

export function readGuardLog(file: string) {
  const events = existsSync(file)
    ? readFileSync(file, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as { kind: string; name?: string })
    : [];
  const count = (kind: string) => events.filter((e) => e.kind === kind).length;
  return {
    ready: count("guard-ready") > 0,
    reads: events.filter(
      (e) =>
        e.kind === "mongo-read" && ["find", "aggregate"].includes(e.name ?? ""),
    ).length,
    rejected: count("mongo-rejected"),
    refreshed: count("mongo-refresh"),
    nonGet: count("http-non-get"),
  };
}

type Cleanup = () => void | Promise<void>;
const cleanups: Cleanup[] = [];
async function runCleanups() {
  while (cleanups.length > 0) {
    try {
      await cleanups.pop()?.();
    } catch (error) {
      console.error(`cleanup failed: ${(error as Error).message}`);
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

function sideEnv(side: Side): NodeJS.ProcessEnv {
  return {
    ...process.env,
    NODE_OPTIONS:
      `${process.env.NODE_OPTIONS ?? ""} --import ${JSON.stringify(GUARD)}`.trim(),
    CAPTURE_GUARD_LOG: side.log,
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
    env: sideEnv(side),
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
    { cwd: side.dir, env: sideEnv(side), stdio: ["ignore", fd, fd] },
  );
  let exited = false;
  child.once("exit", () => (exited = true));
  cleanups.push(async () => {
    if (exited) return;
    child.kill("SIGTERM");
    await new Promise((done) => child.once("exit", done));
  });
  for (let i = 0; i < 120; i += 1) {
    if (exited) {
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
  const context = await browser.newContext({
    storageState: options["storage-state"],
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: SCALE,
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });

  await context.route(
    (url) => url.pathname.startsWith("/api/"),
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
  const signedIn = session.ok() && (await session.json()) !== null;
  if (!signedIn) {
    throw new Error(
      "session expired or invalid: log in again and refresh the storage state",
    );
  }
  const response = await context.request.get(
    `http://localhost:${head.port}/api/games/${options.game}`,
  );
  if (!response.ok()) {
    throw new Error(`reading the game failed with HTTP ${response.status()}`);
  }
  assertSixPlayerLineup((await response.json()) as GameForCheck, setIndex);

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

type RunState = { aborted: number; files: string[]; failure?: Error };

function report(options: Options, work: string, state: RunState) {
  const guards = ["before", "after"].map((name) => ({
    name,
    ...readGuardLog(join(work, `${name}-guard.log`)),
  }));
  const total = (key: "rejected" | "refreshed" | "nonGet") =>
    guards.reduce((sum, guard) => sum + guard[key], 0);
  const unengaged = state.failure
    ? []
    : guards.filter((guard) => !guard.ready || guard.reads === 0);

  if (state.failure) console.error(state.failure.message);
  for (const guard of unengaged) {
    console.error(`MongoDB guard did not engage on ${guard.name}`);
  }
  console.log(
    `Mongo writes rejected: ${total("rejected")} | non-GET requests aborted: ${state.aborted} | non-GET requests that reached the server: ${total("nonGet")}`,
  );
  console.log(
    `Session refreshes answered locally: ${total("refreshed")} | base ${options.base}`,
  );
  if (!state.failure) console.log(state.files.join("\n"));
  const ok = !state.failure && unengaged.length === 0 && total("nonGet") === 0;
  process.exitCode = ok ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
