import {
  PRODUCTION_WORKFLOW,
  fail,
  github,
  jobEvidence,
  positiveInteger,
  required,
  successfulJob,
  uniqueCompletedJob,
  validateWorkflowRun,
  workflowJobs,
  workflowRun,
  type DeploymentIdentity,
  type ReleaseState,
  type Review,
} from "./core.ts";

type NativeReview = Omit<Review, "environments"> & {
  environments: { name: string }[];
};

type AcceptanceJob = ReturnType<typeof jobEvidence>;

type HumanApproval = {
  kind: "human";
  runId: string;
  runAttempt: string;
  githubJob: string;
  jobId: string;
  jobName: string;
  environment: string;
  reviewHistory: Review[];
};

type SmokeApproval = {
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

const REVIEW_ENVIRONMENT = "production-release-review";

const SMOKE_JOBS = ["Production smoke", "Classify production smoke"];

export const ACCEPTANCE_JOBS = {
  human: "Accept production QA",
  smoke: "Accept production smoke",
};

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

async function nativeApprovalHistory(runId: string, environment: string) {
  return approvedHistory(
    await github<NativeReview[]>(
      `actions/runs/${positiveInteger(runId, "Workflow run ID")}/approvals`,
    ),
    environment,
  );
}

function protectedJobKey(name: string) {
  const keys: Record<string, string> = {
    [ACCEPTANCE_JOBS.human]: "production-acceptance",
  };
  const key = keys[name];
  if (!key) fail(`Unknown protected workflow job: ${name}`);
  return key;
}

function productionQABinding(state: ReleaseState) {
  return `${state.candidateId}:${state.sha}:${state.productionAlias}`;
}

function productionQAReceipt(
  state: ReleaseState,
  approval: ProductionQAReceipt["approval"],
) {
  return {
    binding: productionQABinding(state),
    runId: state.releaseRunId,
    runAttempt: state.releaseRunAttempt,
    approval,
  };
}

async function protectedJobReceipt(name: string, environment: string) {
  const repository = required("GITHUB_REPOSITORY");
  const runId = required("GITHUB_RUN_ID");
  const runAttempt = required("GITHUB_RUN_ATTEMPT");
  const [run, jobs, reviews] = await Promise.all([
    workflowRun(runId),
    workflowJobs(runId),
    nativeApprovalHistory(runId, environment),
  ]);
  validateWorkflowRun(run, {
    id: runId,
    path: PRODUCTION_WORKFLOW,
    repository,
    attempt: runAttempt,
  });
  const matches = jobs.filter(
    (job) =>
      job.name === name &&
      (!job.run_attempt || String(job.run_attempt) === runAttempt),
  );
  if (
    matches.length !== 1 ||
    !(
      matches[0]!.status === "in_progress" ||
      (matches[0]!.status === "completed" &&
        matches[0]!.conclusion === "success")
    )
  )
    fail(`${name} is not the current protected workflow job`);
  const expectedGithubJob = protectedJobKey(name);
  if (required("GITHUB_JOB") !== expectedGithubJob)
    fail(`${name} is running from an unexpected workflow job`);
  return {
    runId,
    runAttempt,
    githubJob: expectedGithubJob,
    jobId: positiveInteger(matches[0]!.id, `${name} job ID`),
    jobName: name,
    environment,
    reviewHistory: reviews,
  };
}

export async function issueSmokeReceipt(
  state: ReleaseState,
  before: DeploymentIdentity,
  after: DeploymentIdentity,
) {
  const jobs = await workflowJobs(state.releaseRunId);
  return productionQAReceipt(state, {
    kind: "smoke",
    jobs: SMOKE_JOBS.map((name) =>
      jobEvidence(successfulJob(jobs, name, state.releaseRunAttempt)),
    ),
    before,
    after,
  });
}

export async function issueHumanReceipt(state: ReleaseState) {
  return productionQAReceipt(state, {
    kind: "human",
    ...(await protectedJobReceipt(ACCEPTANCE_JOBS.human, REVIEW_ENVIRONMENT)),
  });
}

function sameReview(left: Review, right: Review) {
  return (
    left.state === right.state &&
    left.user?.login === right.user?.login &&
    left.user?.id === right.user?.id &&
    JSON.stringify(left.environments) === JSON.stringify(right.environments)
  );
}

async function verifyProtectedJobReceipt(
  receipt: HumanApproval,
  expectedRunId: string,
  name: string,
) {
  const expectedGithubJob = protectedJobKey(name);
  if (
    !receipt ||
    receipt.runId !== String(expectedRunId) ||
    receipt.jobName !== name ||
    receipt.environment !== REVIEW_ENVIRONMENT ||
    receipt.githubJob !== expectedGithubJob ||
    !Array.isArray(receipt.reviewHistory) ||
    !receipt.reviewHistory.length
  )
    fail(`${name} receipt is not bound to the expected release run`);
  const repository = required("GITHUB_REPOSITORY");
  const [run, jobs, history] = await Promise.all([
    workflowRun(receipt.runId),
    workflowJobs(receipt.runId),
    nativeApprovalHistory(receipt.runId, receipt.environment),
  ]);
  validateWorkflowRun(run, {
    id: receipt.runId,
    path: PRODUCTION_WORKFLOW,
    repository,
    attempt: receipt.runAttempt,
  });
  const job = successfulJob(jobs, name, receipt.runAttempt);
  if (String(job.id) !== receipt.jobId)
    fail(`${name} native job identity changed`);
  if (
    receipt.reviewHistory.some(
      (recorded) => !history.some((actual) => sameReview(recorded, actual)),
    )
  )
    fail(`${name} approval history no longer contains the recorded review`);
}

export function assertProductionQAReceipt(
  state: ReleaseState,
): asserts state is ReleaseState & { productionQA: ProductionQAReceipt } {
  const receipt = state.productionQA;
  if (
    !receipt ||
    receipt.binding !== productionQABinding(state) ||
    receipt.runId !== state.releaseRunId ||
    receipt.runAttempt !== state.releaseRunAttempt
  )
    fail("No production QA receipt is bound to the promoted candidate");
}

async function verifySmokeReceipt(
  state: ReleaseState,
  approval: SmokeApproval,
) {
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
  const names = SMOKE_JOBS;
  if (
    !Array.isArray(approval.jobs) ||
    approval.jobs.length !== names.length ||
    names.some((name, index) => {
      const recorded = approval.jobs[index];
      const job = successfulJob(jobs, name, state.releaseRunAttempt);
      return recorded?.name !== name || recorded.id !== String(job.id);
    }) ||
    [approval.before, approval.after].some(
      (alias) =>
        alias?.deploymentId !== state.candidateId || alias.sha !== state.sha,
    )
  )
    fail("Smoke receipt does not match this release run or candidate");
}

async function assertSingleAcceptance(
  state: ReleaseState,
  kind: keyof typeof ACCEPTANCE_JOBS,
) {
  const jobs = await workflowJobs(state.releaseRunId);
  const conclusion = (name: string) =>
    uniqueCompletedJob(jobs, name, state.releaseRunAttempt)?.conclusion;
  const other = kind === "human" ? "smoke" : "human";
  if (
    conclusion(ACCEPTANCE_JOBS[kind]) !== "success" ||
    conclusion(ACCEPTANCE_JOBS[other]) !== "skipped"
  )
    fail(
      `Exactly one of ${ACCEPTANCE_JOBS.human} or ${ACCEPTANCE_JOBS.smoke} must succeed and the other be skipped`,
    );
}

export async function verifyProductionQAApproval(
  state: ReleaseState & { productionQA: ProductionQAReceipt },
) {
  const { approval } = state.productionQA;
  const kind = approval?.kind;
  if (!Object.hasOwn(ACCEPTANCE_JOBS, kind))
    fail("Production QA receipt has no known approval kind");
  await assertSingleAcceptance(state, kind);
  if (kind === "human")
    await verifyProtectedJobReceipt(
      approval,
      state.releaseRunId,
      ACCEPTANCE_JOBS.human,
    );
  else await verifySmokeReceipt(state, approval);
}
