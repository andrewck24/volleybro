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
  shaAt,
  stagingDomains,
  validateCandidate,
  validateConfiguredPlatform,
  vercel,
  writeState,
  type DeploymentIdentity,
  type ReleaseState,
} from "./core.ts";
import {
  issueHumanReceipt,
  issueSmokeReceipt,
} from "./production-qa-receipt.ts";
import { verifyRecoveryEvidence } from "./recovery-receipt.ts";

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
  await verifyRecoveryEvidence(state);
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

async function authLockVersion(sha: string) {
  const version = (await shaAt(sha, "pnpm-lock.yaml")).match(
    /^ {2}better-auth@([^\s:(]+)/m,
  )?.[1];
  if (!version) fail("better-auth version not found in pnpm-lock.yaml");
  return version;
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
    await command("git", ["diff", "--name-status", "--no-renames", tag, sha])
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
  return envs.some(
    (env) =>
      AUTH_ENV_PATTERN.test(env.key) &&
      ([] as string[]).concat(env.target).includes("production") &&
      !(Number(env.updatedAt) <= released),
  );
}

async function authChange(state: ReleaseState) {
  try {
    const tag = await lastReleaseTag(state.sha);
    if (await authCodeChanged(tag, state.sha)) return "changed";
    const [released, next] = await Promise.all(
      [tag, state.sha].map(authLockVersion),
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
  return { before, after, outcome, auth: await authChange(state) };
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
  const state = await loadState();
  validateConfiguredPlatform(state);
  const { after, outcome, auth } = await smokeVerdict(state);
  await appendOutputs({
    outcome,
    auth,
    after_deployment_id: after.deploymentId,
    after_sha: after.sha,
    auto_accept: String(outcome === "pass" && auth === "unchanged"),
  });
}

export async function recordSmokeAcceptance() {
  const state = await loadState();
  validateConfiguredPlatform(state);
  const before = aliasFromEnv("SMOKE_BEFORE");
  const after = aliasFromEnv("SMOKE_AFTER");
  if (
    required("SMOKE_OUTCOME") !== "pass" ||
    required("SMOKE_AUTH") !== "unchanged" ||
    required("SMOKE_AUTO_ACCEPT") !== "true" ||
    [before, after].some(
      (alias) =>
        alias.deploymentId !== state.candidateId || alias.sha !== state.sha,
    )
  )
    fail(
      "Smoke acceptance refused: classification is not an unchanged-auth pass on the candidate",
    );
  state.productionQA = await issueSmokeReceipt(state, before, after);
  await writeState(required("RELEASE_FINAL_STATE_FILE"), state);
}

export async function recordProductionQA() {
  const state = await loadState();
  validateConfiguredPlatform(state);
  await verifyRecoveryEvidence(state, state.releaseRunId, {
    ignoreExpiry: true,
  });
  const production = await currentAlias();
  if (
    production.deploymentId !== state.candidateId ||
    production.sha !== state.sha
  )
    fail("Production QA does not target the promoted candidate");
  state.productionQA = await issueHumanReceipt(state);
  await writeState(required("RELEASE_FINAL_STATE_FILE"), state);
}
