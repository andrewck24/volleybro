import {
  fail,
  github,
  jobEvidence,
  positiveInteger,
  productionRun,
  required,
  successfulJob,
  uniqueCompletedJob,
  workflowJobs,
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
const HUMAN_GITHUB_JOB = "production-acceptance";

const SMOKE_JOBS = ["Production smoke", "Classify production smoke"];

export const ACCEPTANCE_JOBS = {
  human: "Accept production QA",
  smoke: "Accept production smoke",
};

async function nativeApprovalHistory(runId: string) {
  const history = await github<NativeReview[]>(
    `actions/runs/${positiveInteger(runId, "Workflow run ID")}/approvals`,
  );
  if (!Array.isArray(history)) fail("Workflow approval history is invalid");
  const reviews = history
    .filter(
      (entry) =>
        entry.state === "approved" &&
        entry.environments?.some((item) => item.name === REVIEW_ENVIRONMENT) &&
        entry.user?.login &&
        Number.isInteger(entry.user?.id),
    )
    .map((entry) => ({
      state: "approved",
      environments: entry.environments.map((item) => item.name).sort(),
      user: { login: entry.user.login, id: entry.user.id },
    }));
  if (!reviews.length)
    fail(`${REVIEW_ENVIRONMENT} has no native approval history`);
  return reviews;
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
  const name = ACCEPTANCE_JOBS.human;
  const runId = required("GITHUB_RUN_ID");
  const runAttempt = required("GITHUB_RUN_ATTEMPT");
  const [{ jobs }, reviews] = await Promise.all([
    productionRun(runId, runAttempt),
    nativeApprovalHistory(runId),
  ]);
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
  if (required("GITHUB_JOB") !== HUMAN_GITHUB_JOB)
    fail(`${name} is running from an unexpected workflow job`);
  return productionQAReceipt(state, {
    kind: "human",
    runId,
    runAttempt,
    githubJob: HUMAN_GITHUB_JOB,
    jobId: positiveInteger(matches[0]!.id, `${name} job ID`),
    jobName: name,
    environment: REVIEW_ENVIRONMENT,
    reviewHistory: reviews,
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

async function verifyHumanReceipt(state: ReleaseState, receipt: HumanApproval) {
  const name = ACCEPTANCE_JOBS.human;
  if (
    receipt.runId !== state.releaseRunId ||
    receipt.jobName !== name ||
    receipt.environment !== REVIEW_ENVIRONMENT ||
    receipt.githubJob !== HUMAN_GITHUB_JOB ||
    !Array.isArray(receipt.reviewHistory) ||
    !receipt.reviewHistory.length
  )
    fail(`${name} receipt is not bound to the expected release run`);
  const [{ jobs }, history] = await Promise.all([
    productionRun(receipt.runId, receipt.runAttempt),
    nativeApprovalHistory(receipt.runId),
  ]);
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
  const { jobs } = await productionRun(
    state.releaseRunId,
    state.releaseRunAttempt,
  );
  if (
    !Array.isArray(approval.jobs) ||
    approval.jobs.length !== SMOKE_JOBS.length ||
    SMOKE_JOBS.some((name, index) => {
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
  if (kind === "human") await verifyHumanReceipt(state, approval);
  else await verifySmokeReceipt(state, approval);
}
