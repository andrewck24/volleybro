import {
  execFile as execFileCallback,
  type ExecFileOptionsWithStringEncoding,
} from "node:child_process";
import fs from "node:fs/promises";
import { promisify } from "node:util";

export const execFile = promisify(execFileCallback);
export type CommandError = Error & { code?: number; stderr?: string };

export type WorkflowStep = {
  name: string;
  status: string;
  conclusion: string | null;
};
type WorkflowJob = WorkflowStep & {
  id: number;
  run_attempt?: number;
  steps?: WorkflowStep[];
};
export type WorkflowRun = {
  id: number;
  path: string;
  repository?: { id: number; full_name: string };
  head_repository?: { id: number; full_name: string };
  event: string;
  head_sha: string;
  head_branch: string;
  run_attempt: number;
  workflow_id: number;
  status: string;
  actor?: { login: string };
  triggering_actor?: { login: string };
};
export type Workflow = { id: number; path: string };
export type Inventory<T> = T & { total_count: number };
export type PullRequest = {
  number: number;
  state: string;
  merged: boolean;
  draft: boolean;
  merged_at: string | null;
  merge_commit_sha: string | null;
  user?: { login: string };
  title: string;
  html_url: string;
  base: { ref: string; sha: string; repo: { full_name: string } };
  head: { ref: string; sha: string; repo?: { full_name: string } };
};
export type Review = {
  state: string;
  environments: string[];
  user: { login: string; id: number };
};
type NativeReview = Omit<Review, "environments"> & {
  environments: { name: string }[];
};

type Deployment = {
  id: string;
  readyState: string;
  target: string;
  projectId: string;
  meta?: { releaseSha?: string; githubCommitSha?: string };
  alias: string[];
  automaticAliases?: string[];
  createdAt: number;
};
export type DeploymentIdentity = { deploymentId: string; sha: string };
type Baseline = DeploymentIdentity & { updatedAt: string };
export type PackageVersion = { version: string };
type SourceRevision = { baseline: { sha: string }; sha: string };

type Scope = "unit" | "integration";
export type SourceScopeReceipt = Awaited<
  ReturnType<typeof sourceScopeEvidence>
>;
type SourceQAReceipt = {
  sourceSha: string;
  boundRunId: string;
  boundRunAttempt: string;
  scopes: Record<Scope, SourceScopeReceipt>;
};
type CompatibilityReceipt = {
  runId: string;
  runAttempt: string;
  jobId: string;
  path: string;
  baselineSha: string;
  sourceSha: string;
  sourceTree: string;
  result: string;
};
export type RecoveryPlan = Awaited<
  ReturnType<typeof recoveryCompatibilityPlan>
>;
type RecoveryFacts = Awaited<ReturnType<typeof recoveryReceiptFacts>>;
type RecoveryEvidence = {
  schemaVersion: number;
  runId: string;
  runAttempt: string;
  issuedAt: string;
  expiresAt: string;
  facts: RecoveryFacts;
};
type AcceptanceJob = ReturnType<typeof jobEvidence>;
export type HumanApproval = {
  kind: "human";
  runId: string;
  runAttempt: string;
  githubJob: string;
  jobId: string;
  jobName: string;
  environment: string;
  reviewHistory: Review[];
};
export type SmokeApproval = {
  kind: "smoke";
  jobs: AcceptanceJob[];
  before: DeploymentIdentity;
  after: DeploymentIdentity;
};
export type ProductionQAReceipt = {
  binding: string;
  runId: string;
  runAttempt: string;
  approval: HumanApproval | SmokeApproval;
};
export type Authorization = {
  owner: string;
  runId: string;
  pullRequest: string;
  sha: string;
  mode: string;
};
export type ReleaseState = {
  stateVersion: number;
  sha: string;
  controllerSha: string;
  releaseRunId: string;
  releaseRunAttempt: string;
  releaseMode: string;
  candidateId: string;
  projectId: string;
  productionAlias: string;
  baseline: Baseline;
  reviewedSource?: { reviewedSha: string; releaseSha: string; tree: string };
  authorization?: Authorization;
  sourceQA?: SourceQAReceipt;
  compatibilityTest?: CompatibilityReceipt | null;
  recoveryEvidence?: RecoveryEvidence;
  productionQA?: ProductionQAReceipt;
  recovery?: {
    verified: boolean;
    owner: string;
    runId: string;
    runAttempt: string;
    originalRunId: string;
  };
};

const VERCEL_API = "https://api.vercel.com";
const SHA_PATTERN = /^[0-9a-f]{40}$/;
export const RELEASE_STATE_VERSION = 4;
export const PRODUCTION_WORKFLOW = ".github/workflows/production-release.yml";
export const CI_WORKFLOW = ".github/workflows/ci.yml";
export const REVIEW_ENVIRONMENT = "production-release-review";
export const RECOVERY_RECEIPT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const RECOVERY_COMPATIBILITY_TEST =
  "test/integration/persistence/release-compatibility.itest.ts";
export const AUTH_CONTRACT_PATTERNS = [
  /^src\/infrastructure\/services\/auth\//,
  /^src\/app\/api\/auth\//,
  /^src\/lib\/auth\.ts$/,
];
export const SMOKE_JOBS = ["Production smoke", "Classify production smoke"];
const COMPATIBILITY_TEST_JOB = "Run release compatibility suite";
export const ACCEPTANCE_JOBS = {
  human: "Accept production QA",
  smoke: "Accept production smoke",
};
const PERSISTED_CONTRACT_PATTERNS = [
  ...AUTH_CONTRACT_PATTERNS,
  /^src\/infrastructure\/db\//,
  /^src\/applications\/(?:usecases|repositories)\//,
  /^src\/app\/api\//,
  /^src\/entities\//,
  /^src\/interface\//,
  /^(?:pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc)$/,
];
const APP_SOURCE_PATTERN = /^src\//;
const KNOWN_UNRELATED_PATTERNS = [
  /^\.changeset\//,
  /^\.nvmrc$/,
  /^\.github\//,
  /^blueprint\//,
  /^docs\//,
  /^scripts\//,
  /^test\//,
  /^public\//,
  /^src\/.*(?:__tests__|\.(?:test|spec)\.)/,
  /^src\/(?:components|stories|styles)\//,
  /^CHANGELOG\.md$/,
  /^(?:README|CONTRIBUTING|CODING_STANDARDS|WORKFLOW|LICENSE)(?:\.|$)/,
  /^(?:eslint|jest|next|playwright|postcss|prettier|tailwind|tsconfig)[^.]*\.config\./,
  /^tsconfig\.json$/,
  /^\.?(?:editorconfig|gitignore|prettierignore)$/,
  /^\.(?:agents|claude|storybook|husky|impeccable)\//,
  /^(?:AGENTS|CLAUDE|DESIGN|GLOSSARY|PRODUCT)\.md$/,
  /^README\.zh-TW\.md$/,
  /^skills-lock\.json$/,
  /^commitlint(?:\.[a-z]+)?\.config\./,
  /^knip\.json$/,
  /^\.(?:worktreeinclude|markdownlint[^/]*|diagram-design)$/,
];
const UNRELATED_MANIFEST_KEYS: Record<string, string[]> = {
  "package.json": ["version", "devDependencies", "scripts", "packageManager"],
  "vercel.json": ["git"],
};
export const SOURCE_QA_SCOPES = [
  ["unit", "Test"],
  ["integration", "Integration"],
] as const;

export function fail(message: string): never {
  throw new Error(message);
}

export function required(name: string) {
  const value = process.env[name];
  if (!value) fail(`Missing required environment value: ${name}`);
  return value;
}

export async function command(
  bin: string,
  args: string[],
  {
    trim = true,
    ...options
  }: ExecFileOptionsWithStringEncoding & { trim?: boolean } = {},
) {
  try {
    const result = await execFile(bin, args, {
      maxBuffer: 8 * 1024 * 1024,
      ...options,
    });
    return trim ? result.stdout.trim() : result.stdout;
  } catch (error) {
    const { stderr, message } = error as CommandError;
    fail(`${bin} ${args[0]} failed: ${stderr?.trim() || message}`);
  }
}

export async function vercel<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const team = process.env.VERCEL_TEAM_ID;
  const url = new URL(`${VERCEL_API}${path}`);
  if (team) url.searchParams.set("teamId", team);
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(30_000),
    headers: {
      Authorization: `Bearer ${required("VERCEL_TOKEN")}`,
      ...(options.body && { "Content-Type": "application/json" }),
    },
  });
  if (!response.ok) fail(`Vercel API ${response.status} for ${path}`);
  const body = await response.text();
  return body ? json<T>(body, "Vercel API response") : (undefined as T);
}

export async function moveProduction(
  endpoint: string,
  expected: DeploymentIdentity,
  previous: DeploymentIdentity,
) {
  let requestError;
  try {
    await vercel(endpoint, { method: "POST", body: "{}" });
  } catch (error) {
    requestError = error;
  }
  const deadline = Date.now() + 120_000;
  do {
    const actual = await currentAlias();
    if (
      actual.deploymentId === expected.deploymentId &&
      actual.sha === expected.sha
    )
      return actual;
    if (
      actual.deploymentId !== previous.deploymentId ||
      actual.sha !== previous.sha
    )
      fail("Production alias changed to an unexpected deployment or source");
    if (requestError) throw requestError;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  } while (Date.now() < deadline);
  fail("Production transition not confirmed; stop for human recovery");
}

export async function github<T>(path: string): Promise<T> {
  const repository = required("GITHUB_REPOSITORY");
  return JSON.parse(
    await command("gh", ["api", `repos/${repository}/${path}`]),
  );
}

export async function shaAt(ref: string, path: string) {
  return command("git", ["show", `${ref}:${path}`], { trim: false });
}

export function json<T>(value: string, label: string): T {
  try {
    return JSON.parse(value);
  } catch {
    fail(`Invalid JSON in ${label}`);
  }
}

export function exactSha(value: unknown, label: string) {
  const sha = String(value || "").toLowerCase();
  if (!SHA_PATTERN.test(sha)) fail(`${label} must be a full 40-character SHA`);
  return sha;
}

export function positiveInteger(value: unknown, label: string) {
  const result = String(value || "");
  if (!/^[1-9]\d*$/.test(result)) fail(`${label} must be a positive integer`);
  return result;
}

function workflowFile(run: WorkflowRun) {
  return String(run?.path || "").split("@")[0];
}

export function hostname(value: unknown, label: string) {
  const raw = String(value || "").toLowerCase();
  let url;
  try {
    url = new URL(`https://${raw}`);
  } catch {
    fail(`${label} must be a hostname`);
  }
  if (
    !raw ||
    url.hostname !== raw ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.port
  )
    fail(`${label} must be a hostname`);
  return raw;
}

function validateStateSchema(state: ReleaseState) {
  if (state.stateVersion !== RELEASE_STATE_VERSION)
    fail("Release state does not use the current QA receipt contract");
  exactSha(state.sha, "Release state SHA");
  exactSha(state.controllerSha, "Release state controller SHA");
  positiveInteger(state.releaseRunId, "Release state run ID");
  positiveInteger(state.releaseRunAttempt, "Release state run attempt");
  if (!state.candidateId || !state.baseline?.deploymentId)
    fail("Release state is missing deployment identity");
  if (!state.projectId || !state.productionAlias)
    fail("Release state is missing its platform binding");
  if (!["normal", "normal-retry", "hotfix"].includes(state.releaseMode))
    fail("Release state has no trusted release mode");
}

export function validateConfiguredPlatform(state: ReleaseState) {
  validateStateSchema(state);
  if (
    state.projectId !== required("VERCEL_PROJECT_ID") ||
    state.productionAlias !==
      hostname(required("PRODUCTION_ALIAS"), "Production alias")
  )
    fail("Release state platform binding does not match current configuration");
}

export function validateWorkflowRun(
  run: WorkflowRun,
  {
    id,
    path: expectedPath,
    repository,
    event,
    sha,
    attempt,
  }: {
    id?: string | number;
    path?: string;
    repository?: string;
    event?: string;
    sha?: string;
    attempt?: string | number;
  } = {},
) {
  if (
    (id && String(run?.id) !== String(id)) ||
    workflowFile(run) !== expectedPath ||
    run.repository?.full_name !== repository ||
    run.head_repository?.full_name !== repository ||
    (event && run.event !== event) ||
    (sha && run.head_sha !== sha) ||
    (attempt && String(run.run_attempt) !== String(attempt))
  )
    fail(`Untrusted ${expectedPath || "workflow"} run provenance`);
  return run;
}

export async function workflowRun(id: string | number) {
  return github<WorkflowRun>(
    `actions/runs/${positiveInteger(id, "Workflow run ID")}`,
  );
}

export async function workflowJobs(id: string | number) {
  const response = await github<Inventory<{ jobs: WorkflowJob[] }>>(
    `actions/runs/${positiveInteger(id, "Workflow run ID")}/jobs?filter=latest&per_page=100`,
  );
  if (
    !Array.isArray(response.jobs) ||
    response.total_count > response.jobs.length
  )
    fail("Workflow job inventory is incomplete");
  return response.jobs;
}

export function uniqueCompletedJob(
  jobs: WorkflowJob[],
  name: string,
  attempt: string | number,
) {
  const matches = jobs.filter(
    (job) =>
      job.name === name &&
      (!job.run_attempt || String(job.run_attempt) === String(attempt)),
  );
  return matches.length === 1 && matches[0]!.status === "completed"
    ? matches[0]
    : undefined;
}

export function successfulJob(
  jobs: WorkflowJob[],
  name: string,
  attempt: string | number,
) {
  const job = uniqueCompletedJob(jobs, name, attempt);
  if (job?.conclusion !== "success")
    fail(`${name} is not a unique successful native workflow job`);
  return job;
}

export function jobEvidence(job: WorkflowJob) {
  return {
    id: positiveInteger(job.id, `${job.name} job ID`),
    name: job.name,
    conclusion: job.conclusion,
  };
}

function approvedHistory(history: NativeReview[], environment: string) {
  if (!Array.isArray(history)) fail("Workflow approval history is invalid");
  const reviews = history
    .filter(
      (entry) =>
        entry.state === "approved" &&
        entry.environments?.some((item) => item.name === environment) &&
        entry.user?.login &&
        Number.isInteger(entry.user?.id),
    )
    .map((entry) => ({
      state: "approved",
      environments: entry.environments.map((item) => item.name).sort(),
      user: { login: entry.user.login, id: entry.user.id },
    }));
  if (!reviews.length) fail(`${environment} has no native approval history`);
  return reviews;
}

export async function nativeApprovalHistory(
  runId: string,
  environment: string,
) {
  return approvedHistory(
    await github<NativeReview[]>(
      `actions/runs/${positiveInteger(runId, "Workflow run ID")}/approvals`,
    ),
    environment,
  );
}

export function protectedJobKey(name: string) {
  const keys: Record<string, string> = {
    [ACCEPTANCE_JOBS.human]: "production-acceptance",
  };
  const key = keys[name];
  if (!key) fail(`Unknown protected workflow job: ${name}`);
  return key;
}

export function deploymentSourceSha(value: Deployment, label: string) {
  const candidates = [value.meta?.releaseSha, value.meta?.githubCommitSha]
    .filter(Boolean)
    .map((sha) => exactSha(sha, `${label} source SHA`));
  if (!candidates.length || new Set(candidates).size !== 1)
    fail(`${label} has no single trustworthy source SHA`);
  return candidates[0]!;
}

export async function stagingDomains() {
  const id = required("VERCEL_PROJECT_ID");
  const project = await vercel<{
    id: string;
    ssoProtection?: { deploymentType: string };
  }>(`/v9/projects/${id}`);
  if (
    project.id !== id ||
    project.ssoProtection?.deploymentType !== "all_except_custom_domains"
  )
    fail("Production staging requires project-bound Standard Protection");
  const result = await vercel<{
    domains: {
      name: string;
      gitBranch?: string;
      customEnvironmentId?: string;
      redirect?: string;
    }[];
    pagination?: { next?: number };
  }>(`/v9/projects/${id}/domains?limit=100`);
  if (!Array.isArray(result.domains) || result.pagination?.next)
    fail("Project domain inventory is incomplete");
  const production = result.domains.find(
    (domain) => domain.name === required("PRODUCTION_ALIAS"),
  );
  if (
    !production ||
    production.gitBranch ||
    production.customEnvironmentId ||
    production.redirect
  )
    fail("Production alias is not a production domain of this project");
  return new Set(result.domains.map((domain) => domain.name));
}

export function validateCandidate(
  candidate: Deployment,
  id: string,
  sha: string,
  domains: Set<string>,
) {
  if (
    candidate.id !== id ||
    candidate.readyState !== "READY" ||
    candidate.target !== "production" ||
    candidate.projectId !== required("VERCEL_PROJECT_ID")
  )
    fail("Candidate identity, readiness, or production target is invalid");
  if (deploymentSourceSha(candidate, "Candidate deployment") !== sha)
    fail("Candidate source SHA does not match the authorized release SHA");
  if (
    !Array.isArray(candidate.alias) ||
    candidate.alias.some(
      (alias) =>
        domains.has(alias) ||
        !Array.isArray(candidate.automaticAliases) ||
        !candidate.automaticAliases.includes(alias),
    )
  )
    fail("Candidate has a production or unknown alias");
}

export function assertBaseline(actual: Baseline, expected: Baseline) {
  if (
    actual.deploymentId !== expected.deploymentId ||
    actual.updatedAt !== expected.updatedAt ||
    actual.sha !== expected.sha
  )
    fail("Production baseline changed while candidate was being reviewed");
}

export async function changedSourcePaths(state: SourceRevision) {
  return (
    await command("git", [
      "diff",
      "--name-only",
      "--no-renames",
      `${exactSha(state.baseline.sha, "Production baseline SHA")}..${exactSha(state.sha, "Release source SHA")}`,
    ])
  )
    .split("\n")
    .filter(Boolean)
    .sort();
}

export async function persistedContractChanges(state: SourceRevision) {
  const changedPaths = await changedSourcePaths(state);
  const contractPaths = changedPaths.filter(
    (file) =>
      PERSISTED_CONTRACT_PATTERNS.some((pattern) => pattern.test(file)) ||
      (APP_SOURCE_PATTERN.test(file) &&
        !KNOWN_UNRELATED_PATTERNS.some((pattern) => pattern.test(file))),
  );
  const manifestClass: Record<
    string,
    "unclassified" | "contract" | "unrelated"
  > = {};
  for (const file of Object.keys(UNRELATED_MANIFEST_KEYS)) {
    if (!changedPaths.includes(file)) continue;
    try {
      const [baseline, candidate] = await Promise.all(
        [state.baseline.sha, state.sha].map(
          async (sha) =>
            JSON.parse(
              await command("git", ["show", `${sha}:${file}`]),
            ) as Record<string, unknown>,
        ),
      );
      const keys = new Set([
        ...Object.keys(baseline!),
        ...Object.keys(candidate!),
      ]);
      let hasDependencyChange = false;
      let hasUnknownChange = false;
      for (const key of keys) {
        if (
          JSON.stringify(baseline![key]) === JSON.stringify(candidate![key]) ||
          UNRELATED_MANIFEST_KEYS[file]!.includes(key)
        )
          continue;
        if (
          file === "package.json" &&
          [
            "dependencies",
            "optionalDependencies",
            "peerDependencies",
            "pnpm",
          ].includes(key)
        )
          hasDependencyChange = true;
        else hasUnknownChange = true;
      }
      manifestClass[file] = hasUnknownChange
        ? "unclassified"
        : hasDependencyChange
          ? "contract"
          : "unrelated";
    } catch {
      manifestClass[file] = "unclassified";
    }
  }
  if (manifestClass["package.json"] === "contract")
    contractPaths.push("package.json");
  const unclassifiedPaths = changedPaths.filter(
    (file) =>
      !(file in manifestClass && manifestClass[file] !== "unclassified") &&
      !contractPaths.includes(file) &&
      !KNOWN_UNRELATED_PATTERNS.some((pattern) => pattern.test(file)),
  );
  return { changedPaths, contractPaths, unclassifiedPaths };
}

async function sourcePathExists(sha: string, sourcePath: string) {
  const listing = await command("git", [
    "ls-tree",
    "--full-tree",
    "--name-only",
    sha,
    "--",
    sourcePath,
  ]);
  return listing !== "";
}

export async function recoveryCompatibilityPlan(state: ReleaseState) {
  const { changedPaths, contractPaths, unclassifiedPaths } =
    await persistedContractChanges(state);
  if (unclassifiedPaths.length > 0)
    fail(
      `Cannot classify changed paths for production-data compatibility: ${unclassifiedPaths.join(", ")}`,
    );
  const isForwardOnly =
    contractPaths.length > 0 &&
    !(await sourcePathExists(state.sha, RECOVERY_COMPATIBILITY_TEST));
  const isCompatibilityRequired = contractPaths.length > 0 && !isForwardOnly;
  if (isCompatibilityRequired) {
    const sourceTree = await command("git", [
      "rev-parse",
      `${exactSha(state.sha, "Release source SHA")}^{tree}`,
    ]);
    if (sourceTree !== state.sourceQA?.scopes?.integration?.testedTree)
      fail(
        "Compatibility test source tree does not match trusted integration CI",
      );
  }
  return {
    changedPaths,
    contractPaths,
    unclassifiedPaths,
    required: isCompatibilityRequired,
    forwardOnly: isForwardOnly,
  };
}

export async function nativeCompatibilityJob(state: ReleaseState) {
  const [run, jobs] = await Promise.all([
    workflowRun(state.releaseRunId),
    workflowJobs(state.releaseRunId),
  ]);
  validateWorkflowRun(run, {
    id: state.releaseRunId,
    path: PRODUCTION_WORKFLOW,
    repository: required("GITHUB_REPOSITORY"),
    attempt: state.releaseRunAttempt,
  });
  const job = successfulJob(
    jobs,
    COMPATIBILITY_TEST_JOB,
    state.releaseRunAttempt,
  );
  const steps = (job.steps || []).filter(
    (step) => step.name === "Run exact-baseline compatibility suite",
  );
  if (steps.length !== 1 || steps[0]!.conclusion !== "success")
    fail("Exact-baseline compatibility suite and report did not pass natively");
  return { run, job };
}

async function verifyCompatibilityTestStep(
  state: ReleaseState,
  receipt: ReleaseState["compatibilityTest"],
) {
  if (
    !receipt ||
    receipt.runId !== String(state.releaseRunId) ||
    receipt.runAttempt !== String(state.releaseRunAttempt) ||
    receipt.baselineSha !== state.baseline.sha ||
    receipt.sourceSha !== state.sha ||
    receipt.sourceTree !== state.sourceQA?.scopes?.integration?.testedTree ||
    receipt.path !== RECOVERY_COMPATIBILITY_TEST ||
    receipt.result !== "success"
  )
    fail("Exact-baseline compatibility test receipt is missing or mismatched");
  const { job } = await nativeCompatibilityJob(state);
  if (String(job.id) !== receipt.jobId)
    fail("Exact-baseline compatibility suite and report did not pass natively");
  return receipt;
}

export async function recoveryReceiptFacts(
  state: ReleaseState & { sourceQA: SourceQAReceipt },
) {
  const {
    contractPaths,
    unclassifiedPaths,
    required: isCompatibilityRequired,
    forwardOnly: isForwardOnly,
  } = await recoveryCompatibilityPlan(state);
  const integration = state.sourceQA?.scopes?.integration;
  if (
    !integration ||
    integration.testedTree !== state.sourceQA.scopes.unit?.testedTree
  )
    fail(
      "Recovery proof requires unit and integration receipts for one source tree",
    );

  const policy = isForwardOnly
    ? "production-forward-only"
    : contractPaths.length === 0
      ? "production-contract-unchanged"
      : "production-targeted-integration-proof";
  let compatibilityTest;
  if (isCompatibilityRequired) {
    compatibilityTest = await verifyCompatibilityTestStep(
      state,
      state.compatibilityTest,
    );
  }

  const scope = (evidence: SourceScopeReceipt) => ({
    scope: evidence.scope,
    sourceSha: evidence.sourceSha,
    testedSha: evidence.testedSha,
    testedTree: evidence.testedTree,
    producerSha: evidence.producerSha,
    producerRunId: evidence.producerRunId,
    producerRunAttempt: evidence.producerRunAttempt,
    workflowId: evidence.workflowId,
    workflowPath: evidence.workflowPath,
    workflowBlob: evidence.workflowBlob,
    job: {
      id: evidence.job?.id,
      name: evidence.job?.name,
      conclusion: evidence.job?.conclusion,
    },
  });
  return {
    repository: required("GITHUB_REPOSITORY"),
    release: {
      runId: String(state.releaseRunId),
      runAttempt: String(state.releaseRunAttempt),
      controllerSha: state.controllerSha,
      mode: state.releaseMode,
      sourceSha: state.sha,
      sourceTree: integration.testedTree,
    },
    baseline: state.baseline,
    candidate: {
      deploymentId: state.candidateId,
      sourceSha: state.sha,
      projectId: state.projectId,
    },
    database: {
      productionActive: true,
      policy,
      changedContractPaths: contractPaths,
      unclassifiedPaths,
      compatibilityTest,
      integration: scope(integration),
      rollbackAllowed: !isForwardOnly,
    },
    ci: {
      unit: scope(state.sourceQA.scopes.unit),
      integration: scope(integration),
    },
  };
}

export async function verifyRecoveryEvidence(
  state: ReleaseState,
  expectedRunId = state.releaseRunId,
  { ignoreExpiry = false } = {},
) {
  assertSourceQAReceipt(state, expectedRunId);
  const receipt = state.recoveryEvidence;
  if (
    !receipt ||
    receipt.schemaVersion !== 2 ||
    receipt.runId !== String(expectedRunId) ||
    !Number.isFinite(Date.parse(receipt.issuedAt)) ||
    !Number.isFinite(Date.parse(receipt.expiresAt)) ||
    Date.parse(receipt.issuedAt) > Date.now() + 5 * 60 * 1000 ||
    Date.parse(receipt.expiresAt) - Date.parse(receipt.issuedAt) >
      RECOVERY_RECEIPT_TTL_MS
  )
    fail(
      "Recovery receipt is missing, malformed, or bound to another release run",
    );
  if (!ignoreExpiry && Date.parse(receipt.expiresAt) <= Date.now())
    fail("Recovery receipt expired");
  const facts = await recoveryReceiptFacts(state);
  if (JSON.stringify(receipt.facts) !== JSON.stringify(facts))
    fail(
      "Recovery receipt no longer matches the trusted source, baseline, candidate, or data contract",
    );
  await verifySourceQAScopes(state);
  return receipt;
}

export async function verifySourceQAScopes(
  state: ReleaseState & { sourceQA: SourceQAReceipt },
) {
  for (const [scope, name] of SOURCE_QA_SCOPES) {
    await verifyReusableSourceQA(state, state.sourceQA.scopes[scope], name);
  }
}

export function assertTagSha(actual: string, expected: string, tag: string) {
  if (actual && actual !== expected)
    fail(`${tag} already points at a different commit`);
}

export function assertExistingTagSha(
  actual: string,
  expected: string,
  tag: string,
) {
  if (!actual) fail(`Could not verify remote target for ${tag}`);
  assertTagSha(actual, expected, tag);
}

export function remoteTagTarget(output: string, tag: string) {
  const refs = new Map(
    output
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [sha, ref] = line.split("\t");
        return [ref, sha];
      }),
  );
  return refs.get(`refs/tags/${tag}^{}`) || refs.get(`refs/tags/${tag}`) || "";
}

export async function isAncestor(base: string, head: string) {
  try {
    await execFile("git", ["merge-base", "--is-ancestor", base, head]);
    return true;
  } catch (error) {
    const { code, stderr, message } = error as CommandError;
    if (code === 1) return false;
    fail(`git merge-base failed: ${stderr?.trim() || message}`);
  }
}

export async function assertAncestor(
  base: string,
  head: string,
  message: string,
) {
  if (!(await isAncestor(base, head))) fail(message);
}

function parsedVersion(value: unknown, label: string) {
  const match = String(value || "").match(
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/,
  );
  if (!match) fail(`${label} is not a stable semantic version`);
  return match.slice(1).map(Number) as [number, number, number];
}

function assertPatchVersion(base: string, repair: string) {
  const [baseMajor, baseMinor, basePatch] = parsedVersion(
    base,
    "Deployed package version",
  );
  const [repairMajor, repairMinor, repairPatch] = parsedVersion(
    repair,
    "Hotfix package version",
  );
  if (
    repairMajor !== baseMajor ||
    repairMinor !== baseMinor ||
    repairPatch !== basePatch + 1
  ) {
    fail("Hotfix package version must be one patch above the deployed version");
  }
}

export async function pendingChangesetsAt(ref: string) {
  const files = (
    await command("git", [
      "ls-tree",
      "-r",
      "--name-only",
      ref,
      "--",
      ".changeset",
    ])
  )
    .split("\n")
    .filter(
      (path) =>
        /^\.changeset\/[^/]+\.md$/.test(path) &&
        path !== ".changeset/README.md",
    );
  return new Map(
    await Promise.all(
      files.map(async (path) => [path, await shaAt(ref, path)] as const),
    ),
  );
}

export async function verifyHotfixMetadata(base: string, repair: string) {
  const basePackageText = await shaAt(base, "package.json");
  const repairPackageText = await shaAt(repair, "package.json");
  const basePackage = json<PackageVersion>(basePackageText, "package.json");
  const repairPackage = json<PackageVersion>(repairPackageText, "package.json");
  assertPatchVersion(basePackage.version, repairPackage.version);
  const baseChangelog = await shaAt(base, "CHANGELOG.md");
  const repairChangelog = await shaAt(repair, "CHANGELOG.md");
  if (
    baseChangelog === repairChangelog ||
    !repairChangelog.includes(`## [${repairPackage.version}]`)
  ) {
    fail("Hotfix changelog must describe the patch version");
  }
  if ((await pendingChangesetsAt(repair)).size)
    fail("Hotfix release snapshot must not contain pending changesets");
  return {
    basePackage,
    repairPackage,
    basePackageText,
    repairPackageText,
    baseChangelog,
    repairChangelog,
  };
}

export function releaseOwnerContext() {
  const owner = required("RELEASE_OWNER_LOGIN");
  if (
    required("GITHUB_ACTOR") !== owner ||
    required("GITHUB_TRIGGERING_ACTOR") !== owner ||
    required("GITHUB_EVENT_NAME") !== "workflow_dispatch" ||
    required("GITHUB_REF") !== "refs/heads/main"
  ) {
    fail(
      "Manual release requires release owner dispatch and rerun on trusted main",
    );
  }
  return { owner, runId: required("GITHUB_RUN_ID") };
}

export function validateReleaseAuthorization(
  authorization: Authorization | undefined,
  sha: string,
) {
  const { owner, runId } = releaseOwnerContext();
  if (
    authorization?.owner !== owner ||
    authorization.runId !== runId ||
    authorization.sha !== sha ||
    !["normal-retry", "hotfix"].includes(authorization.mode) ||
    !/^\d+$/.test(authorization.pullRequest)
  )
    fail(
      "Manual release authorization does not match this owner, run and release SHA",
    );
}

export async function deployment(id: string) {
  return vercel<Deployment>(`/v13/deployments/${encodeURIComponent(id)}`);
}

export async function currentAlias() {
  const alias = await vercel<{
    deploymentId: string;
    updatedAt: string | number;
    alias: string;
  }>(`/v4/aliases/${encodeURIComponent(required("PRODUCTION_ALIAS"))}`);
  if (
    !alias.deploymentId ||
    !alias.updatedAt ||
    alias.alias !== required("PRODUCTION_ALIAS")
  )
    fail("Production alias lookup returned unexpected data");
  const source = await deployment(alias.deploymentId);
  if (
    source.id !== alias.deploymentId ||
    source.projectId !== required("VERCEL_PROJECT_ID")
  )
    fail("Production alias deployment identity or project does not match");
  return {
    deploymentId: alias.deploymentId,
    updatedAt: String(alias.updatedAt),
    sha: deploymentSourceSha(source, "Production deployment"),
  };
}

export async function writeState(file: string, state: ReleaseState) {
  await fs.writeFile(file, `${JSON.stringify(state, null, 2)}\n`);
}

export async function appendOutputs(
  values: Record<string, string | boolean | number>,
) {
  const lines = Object.entries(values).map(([key, value]) => `${key}=${value}`);
  if (lines.some((line) => /[\r\n]/.test(line)))
    fail("GitHub output contains an unexpected newline");
  await fs.appendFile(required("GITHUB_OUTPUT"), `${lines.join("\n")}\n`);
}

async function workflowBlob(ref: string) {
  const response = await github<{ path: string; sha: string }>(
    `contents/${CI_WORKFLOW}?ref=${encodeURIComponent(exactSha(ref, "Workflow ref"))}`,
  );
  if (response.path !== CI_WORKFLOW || !SHA_PATTERN.test(response.sha || ""))
    fail("CI workflow blob identity is invalid");
  return response.sha;
}

async function commitTree(sha: string) {
  const commit = await github<{ sha: string; tree?: { sha: string } }>(
    `git/commits/${exactSha(sha, "Tested commit")}`,
  );
  if (commit.sha !== sha) fail("GitHub commit identity changed");
  return exactSha(commit.tree?.sha, "Tested tree");
}

export async function sourceScopeEvidence(
  state: ReleaseState,
  run: WorkflowRun,
  jobs: WorkflowJob[],
  workflow: Workflow,
  scope: Scope,
  name: string,
) {
  const correction =
    run.event === "workflow_dispatch" && run.head_sha === state.controllerSha;
  if (
    !["pull_request", "workflow_dispatch"].includes(run.event) ||
    (!correction &&
      ![state.sha, state.reviewedSource?.reviewedSha].includes(run.head_sha))
  )
    fail("CI run is not associated with the authorized source");
  if (
    correction &&
    (run.head_branch !== "main" ||
      run.actor?.login !== required("RELEASE_OWNER_LOGIN") ||
      run.triggering_actor?.login !== required("RELEASE_OWNER_LOGIN"))
  )
    fail("CI correction must be owner-dispatched from trusted main");
  const job = successfulJob(jobs, name, run.run_attempt);
  const markers = (job.steps || []).filter((step) =>
    /^Source tree /.test(step.name),
  );
  const marker = markers[0];
  const identity = marker?.name.match(
    /^Source tree ([0-9a-f]{40}) at ([0-9a-f]{40})$/,
  );
  if (
    markers.length !== 1 ||
    !identity ||
    marker!.status !== "completed" ||
    marker!.conclusion !== "success"
  )
    fail("CI scope has no successful native tested-tree receipt");
  const tree = identity[1]!;
  const testedSha = identity[2]!;
  const producers = (job.steps || []).filter((step) =>
    /^Producer workflow /.test(step.name),
  );
  const producer = producers[0];
  const producerSha = producer?.name.match(
    /^Producer workflow ([0-9a-f]{40})$/,
  )?.[1];
  if (
    producers.length !== 1 ||
    !producerSha ||
    producer.status !== "completed" ||
    producer.conclusion !== "success" ||
    (correction &&
      (producerSha !== state.controllerSha || testedSha !== state.sha)) ||
    (!correction && producerSha !== testedSha)
  )
    fail("CI scope has no trusted native producer identity");
  const [testedTree, sourceTree, testedBlob, controllerBlob] =
    await Promise.all([
      commitTree(testedSha),
      commitTree(state.sha),
      workflowBlob(producerSha),
      workflowBlob(state.controllerSha),
    ]);
  if (
    tree !== testedTree ||
    tree !== sourceTree ||
    testedBlob !== controllerBlob
  )
    fail("CI scope content or producer workflow is not trusted");
  return {
    kind: "ci-reuse" as const,
    scope,
    sourceSha: state.sha,
    testedSha,
    testedTree: tree,
    producerSha,
    producerRunId: String(run.id),
    producerRunAttempt: String(run.run_attempt),
    workflowId: String(workflow.id),
    workflowPath: CI_WORKFLOW,
    workflowBlob: testedBlob,
    job: jobEvidence(job),
  };
}

export async function verifyReusableSourceQA(
  state: ReleaseState,
  receipt: SourceScopeReceipt,
  expectedName: string,
) {
  const repository = required("GITHUB_REPOSITORY");
  const [workflow, run, jobs] = await Promise.all([
    github<Workflow>("actions/workflows/ci.yml"),
    workflowRun(receipt.producerRunId),
    workflowJobs(receipt.producerRunId),
  ]);
  validateWorkflowRun(run, {
    id: receipt.producerRunId,
    path: CI_WORKFLOW,
    repository,
    attempt: receipt.producerRunAttempt,
  });
  if (
    run.status !== "completed" ||
    String(run.workflow_id) !== receipt.workflowId ||
    workflow.path !== CI_WORKFLOW ||
    String(workflow.id) !== receipt.workflowId
  )
    fail("Reusable source QA producer is no longer trusted");
  const actual = await sourceScopeEvidence(
    state,
    run,
    jobs,
    workflow,
    receipt.scope,
    expectedName,
  );
  if (JSON.stringify(actual) !== JSON.stringify(receipt))
    fail("Reusable source QA native job receipt changed");
}

export function assertSourceQAReceipt(
  state: ReleaseState,
  expectedRunId = state.releaseRunId,
): asserts state is ReleaseState & { sourceQA: SourceQAReceipt } {
  const receipt = state.sourceQA;
  if (
    !receipt ||
    receipt.sourceSha !== state.sha ||
    receipt.boundRunId !== String(expectedRunId) ||
    receipt.boundRunAttempt !== String(state.releaseRunAttempt) ||
    !receipt.scopes ||
    !(["unit", "integration"] as const).every((scope) => {
      const evidence = receipt.scopes[scope];
      return (
        evidence?.scope === scope &&
        evidence.sourceSha === state.sha &&
        evidence.kind === "ci-reuse" &&
        evidence.job?.id &&
        evidence.job?.name &&
        evidence.job?.conclusion === "success"
      );
    })
  )
    fail("No exact-source QA receipt is bound to this release run");
}

function validateRecoveryMarker(state: ReleaseState) {
  const { owner, runId } = releaseOwnerContext();
  if (
    !state.recovery?.verified ||
    state.recovery.owner !== owner ||
    state.recovery.runId !== runId ||
    state.recovery.runAttempt !== required("GITHUB_RUN_ATTEMPT") ||
    state.recovery.originalRunId !== String(state.releaseRunId)
  )
    fail("Recovery state is not verified for this owner and workflow run");
}

export async function loadState({
  allowRecovery = false,
} = {}): Promise<ReleaseState> {
  const state = json<ReleaseState>(
    await fs.readFile(required("RELEASE_STATE_FILE"), "utf8"),
    "release state",
  );
  if (state.recovery) {
    if (!allowRecovery) fail("Recovery state is not valid for this action");
    validateRecoveryMarker(state);
    if (state.stateVersion !== RELEASE_STATE_VERSION)
      fail("Legacy release artifacts require a fresh authorized release run");
    validateStateSchema(state);
  } else if (state.stateVersion === RELEASE_STATE_VERSION) {
    validateStateSchema(state);
    if (
      state.releaseRunId !== required("GITHUB_RUN_ID") ||
      state.releaseRunAttempt !== (process.env.GITHUB_RUN_ATTEMPT || "1")
    )
      fail("Release state belongs to a different workflow run or attempt");
  } else {
    fail("Legacy release artifacts require a fresh authorized release run");
  }
  if (
    !state.recovery &&
    (state.authorization ||
      process.env.GITHUB_EVENT_NAME === "workflow_dispatch")
  )
    validateReleaseAuthorization(state.authorization, state.sha);
  return state;
}

export function forwardOnlyNotice(facts: RecoveryFacts) {
  return facts.database.rollbackAllowed
    ? ""
    : ` Forward-only: no rollback to ${facts.baseline.sha}`;
}
