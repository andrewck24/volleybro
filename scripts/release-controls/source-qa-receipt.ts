import {
  SHA_PATTERN,
  exactSha,
  fail,
  github,
  jobEvidence,
  required,
  successfulJob,
  validateWorkflowRun,
  workflowJobs,
  workflowRun,
  type Inventory,
  type ReleaseState,
  type Workflow,
  type WorkflowJob,
  type WorkflowRun,
} from "./core.ts";

type Scope = "unit" | "integration";

export type SourceScopeReceipt = Awaited<
  ReturnType<typeof sourceScopeEvidence>
>;

export type SourceQAReceipt = {
  sourceSha: string;
  boundRunId: string;
  boundRunAttempt: string;
  scopes: Record<Scope, SourceScopeReceipt>;
};

const CI_WORKFLOW = ".github/workflows/ci.yml";

const SOURCE_QA_SCOPES = [
  ["unit", "Test"],
  ["integration", "Integration"],
] as const;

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

async function sourceScopeEvidence(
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

async function reusableSourceQA(state: ReleaseState) {
  const scopes: Record<"unit" | "integration", SourceScopeReceipt | null> = {
    unit: null,
    integration: null,
  };
  const rejections: Partial<Record<keyof typeof scopes, string>> = {};
  const repository = required("GITHUB_REPOSITORY");
  const [workflow, ...responses] = await Promise.all([
    github<Workflow>("actions/workflows/ci.yml"),
    ...[
      ...new Set(
        [
          state.sha,
          state.reviewedSource?.reviewedSha,
          state.controllerSha,
        ].filter(Boolean),
      ),
    ].map((sha) =>
      github<Inventory<{ workflow_runs: WorkflowRun[] }>>(
        `actions/workflows/ci.yml/runs?head_sha=${sha}&per_page=100`,
      ),
    ),
  ]);
  if (workflow.path !== CI_WORKFLOW || !Number.isInteger(workflow.id))
    return { scopes, rejections };
  if (
    responses.some(
      (response) =>
        !Array.isArray(response.workflow_runs) ||
        response.total_count > response.workflow_runs.length,
    )
  )
    fail("CI workflow run inventory is incomplete");
  const runs = [
    ...new Map(
      responses
        .flatMap((response) => response.workflow_runs)
        .map((run) => [run.id, run]),
    ).values(),
  ];
  for (const run of runs) {
    try {
      validateWorkflowRun(run, {
        path: CI_WORKFLOW,
        repository,
      });
    } catch {
      continue;
    }
    if (
      run.status !== "completed" ||
      run.workflow_id !== workflow.id ||
      !run.run_attempt
    )
      continue;
    const jobs = await workflowJobs(run.id);
    for (const [scope, name] of SOURCE_QA_SCOPES) {
      if (scopes[scope]) continue;
      try {
        scopes[scope] = await sourceScopeEvidence(
          state,
          run,
          jobs,
          workflow,
          scope,
          name,
        );
      } catch (error) {
        rejections[scope] = (error as Error).message;
      }
    }
    if (scopes.unit && scopes.integration) break;
  }
  return { scopes, rejections };
}

export async function issueSourceQAReceipt(
  state: ReleaseState,
): Promise<SourceQAReceipt> {
  const { scopes, rejections } = await reusableSourceQA(state);
  if (!scopes.unit || !scopes.integration) {
    const reasons = Object.entries(rejections)
      .filter(([scope]) => !scopes[scope as keyof typeof scopes])
      .map(([scope, reason]) => `${scope}: ${reason}`);
    fail(
      `Missing trusted CI evidence for this source tree; complete CI before retrying release${reasons.length ? ` (${reasons.join("; ")})` : ""}`,
    );
  }
  const receipt = {
    sourceSha: state.sha,
    boundRunId: state.releaseRunId,
    boundRunAttempt: state.releaseRunAttempt,
    scopes: { unit: scopes.unit, integration: scopes.integration },
  };
  assertSourceQAReceipt({ ...state, sourceQA: receipt });
  return receipt;
}

async function verifyReusableSourceQA(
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

export async function verifySourceQAScopes(
  state: ReleaseState & { sourceQA: SourceQAReceipt },
) {
  for (const [scope, name] of SOURCE_QA_SCOPES) {
    await verifyReusableSourceQA(state, state.sourceQA.scopes[scope], name);
  }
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
