#!/usr/bin/env node
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import {
  createWriteStream,
  mkdirSync,
  rmSync,
  type WriteStream,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { resolveScopeBase } from "./git-scope.ts";

export const LANE_COMMANDS = {
  static: [
    "pnpm format:check",
    "node scripts/design-document.ts --check",
    "pnpm check:workflow",
    "pnpm typecheck",
    "pnpm lint",
    "pnpm knip --production --check-suppressions",
  ],
  workflow: ["pnpm test:workflow"],
  integration: ["pnpm test:integration"],
  "app-build": ["pnpm build", "node scripts/assert-sw.ts"],
  "app-test": ["pnpm test"],
  blueprint: ["pnpm --filter blueprint test", "pnpm --filter blueprint build"],
} satisfies Record<string, string[]>;

type LaneName = keyof typeof LANE_COMMANDS;
type LaneDecision = { run: boolean; reason: string };
type LanePlan = Record<LaneName, LaneDecision>;
type Attempt = { ok: boolean; output: string };
type LaneResult = {
  lane: LaneName;
  status: "pass" | "fail" | "skip";
  retried?: boolean;
  log?: string;
  seconds: number;
};
type Children = Set<ChildProcess>;

export const LANE_NAMES = Object.keys(LANE_COMMANDS) as LaneName[];
const SOLO_LANES: LaneName[] = ["blueprint", "app-test"];

const LOG_DIR = ".verify-logs";
const JEST_LANES = new Set<string>(["app-test", "integration", "blueprint"]);

function isWorkerSegfault(laneName: string, output: string): boolean {
  return (
    JEST_LANES.has(laneName) &&
    /terminated by another process: signal=SIGSEGV/.test(output)
  );
}

const EVERY_LANE_EXACT = new Set([
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  ".npmrc",
  ".nvmrc",
  "blueprint/package.json",
]);
const EVERY_LANE_PATTERNS = [
  /^tsconfig.*\.json$/,
  /^jest\.config\./,
  /^\.oxlintrc\.json$/,
  /^\.prettierrc/,
  /^prettier\.config\./,
  /^next\.config\./,
  /^postcss\.config\./,
  /^tailwind\.config\./,
];

const APP_SCRIPTS = new Set([
  "scripts/assert-sw.ts",
  "scripts/generate-icons.ts",
]);
const INTEGRATION_PATTERNS = [
  /^src\/(entities|applications|infrastructure|interface|lib)\//,
  /^src\/app\/api\//,
  /^test\/integration\//,
  /^test\/setup\/integration\./,
];

const WORKFLOW_TEST_INPUTS = [
  /^scripts\//,
  /^\.github\//,
  /^\.changeset\/changelog-postprocess\.js$/,
  /^DESIGN\.md$/,
  /^blueprint\/src\/lib\//,
  /^commitlint[\w.]*\.config\.js$/,
  /^src\/app\/globals\.css$/,
  /^src\/entities\//,
  /^src\/infrastructure\/db\//,
];

const BLUEPRINT_INPUTS = [
  /^blueprint\//,
  /^\.github\/workflows\/ci\.yml$/,
  /^DESIGN\.md$/,
  /^\.gitignore$/,
  /^postcss\.config\.ts$/,
  /^test\/support\/gates\.ts$/,
  /^test\/support\/msw\/server\.ts$/,
];

function affectsEveryLane(changedPath: string): boolean {
  if (EVERY_LANE_EXACT.has(changedPath)) return true;
  if (changedPath.includes("/")) return false;
  return EVERY_LANE_PATTERNS.some((pattern) => pattern.test(changedPath));
}

function allLanes(run: boolean, reason: string): LanePlan {
  return Object.fromEntries(
    LANE_NAMES.map((lane) => [lane, { run, reason }]),
  ) as LanePlan;
}

function isDocsOnly(changedPath: string): boolean {
  return (
    changedPath.startsWith("blueprint/") ||
    changedPath.startsWith("docs/") ||
    changedPath.startsWith(".changeset/") ||
    /\.mdx?$/i.test(changedPath)
  );
}

function isWorkflowTooling(changedPath: string): boolean {
  if (changedPath.startsWith(".github/")) return true;
  return changedPath.startsWith("scripts/") && !APP_SCRIPTS.has(changedPath);
}

function isIntegrationOnly(changedPath: string): boolean {
  return (
    changedPath.startsWith("test/integration/") ||
    changedPath.startsWith("test/setup/integration.")
  );
}

function laneFor(
  changedPath: string | undefined,
  reasonWhenNone: string,
): LaneDecision {
  return changedPath
    ? { run: true, reason: `${changedPath} changed` }
    : { run: false, reason: reasonWhenNone };
}

export function planLanes(
  changedPaths: string[] | null,
  { all = false, full = false }: { all?: boolean; full?: boolean } = {},
): LanePlan {
  if (!all) {
    const plan = allLanes(false, "not part of default verify");
    plan.static = { run: true, reason: "default run" };
    plan["app-test"] = { run: true, reason: "default run" };
    return plan;
  }

  if (changedPaths === null) return allLanes(true, "no integration merge-base");
  if (full) return allLanes(true, "full run requested");

  const widening = changedPaths.find(affectsEveryLane);
  if (widening) return allLanes(true, `${widening} changed`);

  const code = changedPaths.filter((p) => !isDocsOnly(p));
  const appLane = laneFor(
    code.find((p) => !isWorkflowTooling(p) && !isIntegrationOnly(p)),
    "no app changes",
  );

  return {
    static: { run: true, reason: "static analysis always runs" },
    workflow: laneFor(
      changedPaths.find((p) => WORKFLOW_TEST_INPUTS.some((re) => re.test(p))),
      "no workflow test input changed",
    ),
    integration: laneFor(
      code.find((p) => INTEGRATION_PATTERNS.some((re) => re.test(p))),
      "no backend or integration-test changes",
    ),
    "app-build": appLane,
    "app-test": appLane,
    blueprint: laneFor(
      changedPaths.find((p) => BLUEPRINT_INPUTS.some((re) => re.test(p))),
      "no Blueprint input changed",
    ),
  };
}

export function laneStages(plan: LanePlan): LaneName[][] {
  const running = LANE_NAMES.filter((lane) => plan[lane].run);
  const together = running.filter((lane) => !SOLO_LANES.includes(lane));
  const serialized = SOLO_LANES.filter((lane) => running.includes(lane));
  return [
    ...(together.length > 0 ? [together] : []),
    ...serialized.map((lane) => [lane]),
  ];
}

function git(args: string[]): string {
  return execFileSync("git", ["-c", "core.quotepath=false", ...args], {
    encoding: "utf8",
  });
}

function diffAgainst(base: string): string[] {
  return git(["diff", "--name-only", "--no-renames", base])
    .split("\n")
    .filter(Boolean);
}

async function getChangedPaths(): Promise<string[] | null> {
  let mergeBase: string;
  try {
    mergeBase = git([
      "merge-base",
      "HEAD",
      await resolveScopeBase(process.cwd()),
    ]).trim();
  } catch {
    return null;
  }

  const diffPaths = diffAgainst(mergeBase);

  const statusPaths = git(["status", "--porcelain"])
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const entry = line.slice(3);
      const arrowIndex = entry.indexOf(" -> ");
      return arrowIndex === -1 ? entry : entry.slice(arrowIndex + 4);
    });

  return [...new Set([...diffPaths, ...statusPaths])];
}

function parseArgs(argv: string[]) {
  return {
    all: argv.includes("--all"),
    full: argv.includes("--full"),
    dryRun: argv.includes("--dry-run"),
  };
}

function prefixLines(laneName: string, stream: NodeJS.WritableStream) {
  let rest = "";
  return {
    write(chunk: Buffer) {
      const lines = (rest + chunk.toString()).split("\n");
      rest = lines.pop() ?? "";
      for (const line of lines) stream.write(`[${laneName}] ${line}\n`);
    },
    flush() {
      if (rest !== "") stream.write(`[${laneName}] ${rest}\n`);
      rest = "";
    },
  };
}

function runCommand(
  command: string,
  laneName: string,
  children: Children,
  sink: (chunk: Buffer) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    children.add(child);
    const out = prefixLines(laneName, process.stdout);
    const err = prefixLines(laneName, process.stderr);
    child.stdout.on("data", (chunk: Buffer) => {
      sink(chunk);
      out.write(chunk);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      sink(chunk);
      err.write(chunk);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      out.flush();
      err.flush();
      children.delete(child);
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with code ${code}`));
    });
  });
}

export async function withSegfaultRerun(
  laneName: string,
  runOnce: () => Promise<Attempt>,
): Promise<{ attempt: Attempt; retried: boolean }> {
  const first = await runOnce();
  if (first.ok || !isWorkerSegfault(laneName, first.output)) {
    return { attempt: first, retried: false };
  }
  process.stderr.write(
    `[${laneName}] a Jest worker died with SIGSEGV; rerunning the lane once\n`,
  );
  return { attempt: await runOnce(), retried: true };
}

async function runAttempt(
  laneName: LaneName,
  children: Children,
  log: WriteStream,
): Promise<Attempt> {
  let output = "";
  const sink = (chunk: Buffer) => {
    log.write(chunk);
    output += chunk;
  };
  try {
    for (const command of LANE_COMMANDS[laneName]) {
      await runCommand(command, laneName, children, sink);
    }
    return { ok: true, output };
  } catch (error) {
    process.stderr.write(`[${laneName}] ${(error as Error).message}\n`);
    return { ok: false, output };
  }
}

async function runLane(
  laneName: LaneName,
  children: Children,
): Promise<LaneResult> {
  const start = Date.now();
  mkdirSync(LOG_DIR, { recursive: true });
  const logPath = `${LOG_DIR}/${laneName}.log`;
  const log = createWriteStream(logPath);
  let runs = 0;
  const { attempt, retried } = await withSegfaultRerun(laneName, () => {
    if (runs++ > 0) log.write("\n--- rerun after a Jest worker SIGSEGV ---\n");
    return runAttempt(laneName, children, log);
  });
  await new Promise<void>((resolve) => log.end(resolve));
  return {
    lane: laneName,
    status: attempt.ok ? "pass" : "fail",
    retried,
    log: logPath,
    seconds: (Date.now() - start) / 1000,
  };
}

function printPlan(plan: LanePlan): void {
  for (const lane of LANE_NAMES) {
    const { run, reason } = plan[lane];
    console.log(`${run ? "run " : "skip"}  ${lane}: ${reason}`);
  }
}

function printSummary(results: LaneResult[]): void {
  console.log("\nlane        status  seconds");
  for (const { lane, status, seconds } of results) {
    console.log(`${lane.padEnd(11)} ${status.padEnd(7)} ${seconds.toFixed(1)}`);
  }
  for (const { lane, status, retried, log } of results) {
    if (retried) console.log(`${lane}: rerun once after a Jest worker SIGSEGV`);
    if (status === "fail") console.log(`${lane}: full output in ${log}`);
  }
}

async function main(): Promise<void> {
  if (process.argv.includes("--pr-scope")) {
    const plan = planLanes(diffAgainst("HEAD^1"), { all: true });
    console.log(`workflow-tests=${plan.workflow.run}`);
    console.log(`blueprint=${plan.blueprint.run}`);
    return;
  }
  const options = parseArgs(process.argv.slice(2));
  const changedPaths = options.all ? await getChangedPaths() : [];
  const plan = planLanes(changedPaths, options);

  printPlan(plan);
  if (options.dryRun) return;
  rmSync(LOG_DIR, { recursive: true, force: true });

  const children: Children = new Set();
  const onSigint = () => {
    for (const child of children) child.kill("SIGINT");
    process.exit(130);
  };
  process.on("SIGINT", onSigint);

  const results: LaneResult[] = [];
  for (const stage of laneStages(plan)) {
    results.push(
      ...(await Promise.all(stage.map((lane) => runLane(lane, children)))),
    );
  }
  process.off("SIGINT", onSigint);

  const skipped = LANE_NAMES.filter((lane) => !plan[lane].run).map(
    (lane): LaneResult => ({ lane, status: "skip", seconds: 0 }),
  );
  printSummary([...results, ...skipped]);

  if (results.some((result) => result.status === "fail")) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
