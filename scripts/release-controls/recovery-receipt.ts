import {
  PRODUCTION_WORKFLOW,
  RECOVERY_COMPATIBILITY_TEST,
  fail,
  recoveryCompatibilityPlan,
  required,
  successfulJob,
  validateWorkflowRun,
  workflowJobs,
  workflowRun,
  type RecoveryPlan,
  type ReleaseState,
} from "./core.ts";
import {
  assertSourceQAReceipt,
  verifySourceQAScopes,
  type SourceQAReceipt,
  type SourceScopeReceipt,
} from "./source-qa-receipt.ts";

export type CompatibilityReceipt = {
  runId: string;
  runAttempt: string;
  jobId: string;
  path: string;
  baselineSha: string;
  sourceSha: string;
  sourceTree: string;
  result: string;
};

type RecoveryFacts = Awaited<ReturnType<typeof recoveryReceiptFacts>>;

export type RecoveryEvidence = {
  schemaVersion: number;
  runId: string;
  runAttempt: string;
  issuedAt: string;
  expiresAt: string;
  facts: RecoveryFacts;
};

const RECOVERY_RECEIPT_SCHEMA_VERSION = 2;
const RECOVERY_RECEIPT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const COMPATIBILITY_TEST_JOB = "Run release compatibility suite";

async function nativeCompatibilityJob(state: ReleaseState) {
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

export async function recordCompatibilityTest(
  state: ReleaseState & { sourceQA: NonNullable<ReleaseState["sourceQA"]> },
  plan: RecoveryPlan,
) {
  if (!plan.required) return null;
  if (required("GITHUB_JOB") !== "recovery-receipt")
    fail("Compatibility proof must be recorded by the recovery receipt job");
  const { run, job } = await nativeCompatibilityJob(state);
  if (run.status !== "in_progress")
    fail("Compatibility proof must be recorded inside its active release run");
  return {
    runId: String(state.releaseRunId),
    runAttempt: String(state.releaseRunAttempt),
    jobId: String(job.id),
    path: RECOVERY_COMPATIBILITY_TEST,
    baselineSha: state.baseline.sha,
    sourceSha: state.sha,
    sourceTree: state.sourceQA.scopes.integration.testedTree,
    result: "success",
  };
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

async function recoveryReceiptFacts(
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

export async function issueRecoveryReceipt(
  state: ReleaseState & { sourceQA: SourceQAReceipt },
): Promise<RecoveryEvidence> {
  const facts = await recoveryReceiptFacts(state);
  const issuedAt = new Date().toISOString();
  return {
    schemaVersion: RECOVERY_RECEIPT_SCHEMA_VERSION,
    runId: state.releaseRunId,
    runAttempt: state.releaseRunAttempt,
    facts,
    issuedAt,
    expiresAt: new Date(
      Date.parse(issuedAt) + RECOVERY_RECEIPT_TTL_MS,
    ).toISOString(),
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
    receipt.schemaVersion !== RECOVERY_RECEIPT_SCHEMA_VERSION ||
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

export function forwardOnlyNotice(facts: RecoveryFacts) {
  return facts.database.rollbackAllowed
    ? ""
    : ` Forward-only: no rollback to ${facts.baseline.sha}`;
}
