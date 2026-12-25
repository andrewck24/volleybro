import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import {
  AUTH_CONTRACT_PATTERNS,
  appendOutputs,
  assertBaseline,
  command,
  currentAlias,
  deployment,
  fail,
  json,
  loadState,
  moveProduction,
  required,
  runAttempt,
  shaAt,
  stagingDomains,
  validateCandidate,
  validateConfiguredPlatform,
  vercel,
  type DeploymentIdentity,
  type ReleaseState,
} from "./core.ts";

type SmokeResult = { project: string; title: string; status: string };
type SmokeSuite = {
  specs?: {
    title: string;
    tests?: { projectName: string; status: string }[];
  }[];
  suites?: SmokeSuite[];
};
type VercelEnvInventory = {
  envs: { key: string; target: string | string[]; updatedAt: number }[];
  pagination?: { next?: number };
};

const AUTH_ENV_PATTERN = /^(?:BETTER_AUTH|AUTH_GOOGLE)_/;
const REQUIRED_AUTH_ENVS = [
  "AUTH_GOOGLE_ID",
  "AUTH_GOOGLE_SECRET",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
];
const AUTH_PACKAGE_PATTERN =
  /^ {2}'?((?:better-auth|@better-auth\/[^@'\s]+)@[^\s:('"]+)/gm;
const SMOKE_SESSION = "@smoke session is valid";
const SMOKE_TEAM = "@smoke test team read-only page";
const SMOKE_EXPECTED: [string, string][] = [
  ["oauth", "@smoke oauth configuration"],
  ...["chromium", "webkit"].flatMap((project) =>
    [SMOKE_SESSION, SMOKE_TEAM].map((title): [string, string] => [
      project,
      title,
    ]),
  ),
];

const aliasFromEnv = (prefix: string): DeploymentIdentity => ({
  deploymentId: required(`${prefix}_DEPLOYMENT_ID`),
  sha: required(`${prefix}_SHA`),
});

export async function promote() {
  const state = await loadState();
  validateConfiguredPlatform(state);
  if (state.sha !== required("RELEASE_SHA")) fail("Release state SHA mismatch");
  assertBaseline(await currentAlias(), state.baseline);
  const candidate = await deployment(state.candidateId);
  validateCandidate(
    candidate,
    state.candidateId,
    state.sha,
    await stagingDomains(),
  );
  const confirmed = await moveProduction(
    `/v10/projects/${required("VERCEL_PROJECT_ID")}/promote/${state.candidateId}`,
    { deploymentId: state.candidateId, sha: state.sha },
    state.baseline,
  );
  await appendOutputs({
    production_deployment_id: confirmed.deploymentId,
    production_sha: confirmed.sha,
  });
}

function smokeOutcome(results: SmokeResult[]) {
  if (!Array.isArray(results)) return "regression";
  if (!results.length) return "infrastructure";
  const found = (project: string, title: string) =>
    results.filter((r) => r.project === project && r.title === title);
  if (SMOKE_EXPECTED.some(([project, title]) => !found(project, title).length))
    return "regression";
  const failed = results.filter(
    (r) => !["expected", "flaky"].includes(r.status),
  );
  if (!failed.length) return "pass";
  const sessionDown = new Set(
    failed
      .filter((r) => r.title === SMOKE_SESSION && r.status === "unexpected")
      .map((r) => r.project),
  );
  return failed.every(
    (r) =>
      sessionDown.has(r.project) &&
      (r.title === SMOKE_SESSION ||
        (r.title === SMOKE_TEAM && r.status === "skipped")),
  )
    ? "infrastructure"
    : "regression";
}

async function authLockVersions(sha: string) {
  const lockfile = await shaAt(sha, "pnpm-lock.yaml");
  const versions = new Set(
    [...lockfile.matchAll(AUTH_PACKAGE_PATTERN)].map((match) => match[1]!),
  );
  if (![...versions].some((entry) => entry.startsWith("better-auth@")))
    fail("better-auth version not found in pnpm-lock.yaml");
  return [...versions].sort().join(" ");
}

async function lastReleaseTag(sha: string) {
  const tag = (
    await command("git", [
      "tag",
      "--list",
      "v[0-9]*",
      "--sort=-v:refname",
      "--merged",
      `${sha}^1`,
    ])
  ).split("\n")[0];
  if (!tag) fail("No release tag precedes this release");
  return tag;
}

async function runtimeCode(ref: string, file: string) {
  return stripTypeScriptTypes(await shaAt(ref, file))
    .replace(/\s+/g, " ")
    .trim();
}

async function authCodeChanged(tag: string, sha: string) {
  const changes = (
    await command("git", [
      "-c",
      "core.quotepath=false",
      "diff",
      "--name-status",
      "--no-renames",
      tag,
      sha,
    ])
  )
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t") as [status: string, file: string])
    .filter(([, file]) =>
      AUTH_CONTRACT_PATTERNS.some((pattern) => pattern.test(file)),
    );
  for (const [status, file] of changes) {
    if (status !== "M") return true;
    try {
      if ((await runtimeCode(tag, file)) !== (await runtimeCode(sha, file)))
        return true;
    } catch {
      return true;
    }
  }
  return false;
}

async function authEnvChanged(tag: string) {
  const released =
    Number(
      await command("git", ["log", "-1", "--format=%ct", `${tag}^{commit}`]),
    ) * 1000;
  if (!released) fail("Release tag has no commit time");
  const { envs, pagination } = await vercel<VercelEnvInventory>(
    `/v10/projects/${required("VERCEL_PROJECT_ID")}/env`,
  );
  if (!Array.isArray(envs) || pagination?.next)
    fail("Vercel env inventory is incomplete");
  const production = envs.filter((env) =>
    ([] as string[]).concat(env.target).includes("production"),
  );
  return (
    REQUIRED_AUTH_ENVS.some(
      (name) => !production.some((env) => env.key === name),
    ) ||
    production.some(
      (env) =>
        AUTH_ENV_PATTERN.test(env.key) && !(Number(env.updatedAt) <= released),
    )
  );
}

async function authChange(state: ReleaseState) {
  try {
    const tag = await lastReleaseTag(state.sha);
    if (await authCodeChanged(tag, state.sha)) return "changed";
    const [released, next] = await Promise.all(
      [tag, state.sha].map(authLockVersions),
    );
    return released !== next || (await authEnvChanged(tag))
      ? "changed"
      : "unchanged";
  } catch {
    return "unknown";
  }
}

async function smokeVerdict(state: ReleaseState) {
  const before = aliasFromEnv("SMOKE_BEFORE");
  const after = await currentAlias();
  const isCandidate = (alias: DeploymentIdentity) =>
    alias.deploymentId === state.candidateId && alias.sha === state.sha;
  const outcome =
    isCandidate(before) && isCandidate(after)
      ? smokeOutcome(json(required("SMOKE_RESULTS"), "smoke results"))
      : "regression";
  return { outcome, auth: await authChange(state) };
}

export async function summarizeSmoke() {
  const report = json<{ suites?: SmokeSuite[] }>(
    await readFile(required("SMOKE_REPORT_FILE"), "utf8").catch(
      () => '{"suites":[]}',
    ),
    "Playwright report",
  );
  const results: SmokeResult[] = [];
  const walk = (suites: SmokeSuite[] = []): void =>
    suites.forEach((suite) => {
      for (const spec of suite.specs || [])
        for (const test of spec.tests || [])
          results.push({
            project: test.projectName,
            title: spec.title,
            status: test.status,
          });
      walk(suite.suites);
    });
  walk(report.suites);
  await appendOutputs({ smoke_results: JSON.stringify(results) });
}

export async function classifySmoke() {
  const smokeAttempt = process.env.SMOKE_RUN_ATTEMPT || runAttempt();
  const state = await loadState((attempt) => attempt === smokeAttempt);
  const isRerunOfEarlierState = state.releaseRunAttempt !== runAttempt();
  if (isRerunOfEarlierState && existsSync(required("PRIOR_VERDICT_FILE")))
    fail("This release was already classified; dispatch normal-retry instead");
  validateConfiguredPlatform(state);
  const { outcome, auth } = await smokeVerdict(state);
  await appendOutputs({
    outcome,
    auth,
    auto_accept: String(outcome === "pass" && auth === "unchanged"),
  });
}
