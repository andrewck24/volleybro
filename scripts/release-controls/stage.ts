import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  RELEASE_STATE_VERSION,
  appendOutputs,
  assertAncestor,
  assertBaseline,
  command,
  currentAlias,
  deployment,
  exactSha,
  fail,
  hostname,
  json,
  loadState,
  persistedContractChanges,
  positiveInteger,
  recoveryCompatibilityPlan,
  required,
  stagingDomains,
  validateCandidate,
  validateConfiguredPlatform,
  validateReleaseAuthorization,
  writeState,
  type Authorization,
  type ReleaseState,
} from "./core.ts";
import { issueSourceQAReceipt } from "./source-qa-receipt.ts";

async function reviewedSourceMapping(
  sha: string,
  authorization: Authorization | undefined,
) {
  if (authorization?.mode === "hotfix") return undefined;
  const reviewed = exactSha(
    await command("git", ["rev-parse", `${sha}^2`]),
    "Reviewed version PR head SHA",
  );
  const [reviewedTree, releaseTree] = await Promise.all([
    command("git", ["rev-parse", `${reviewed}^{tree}`]),
    command("git", ["rev-parse", `${sha}^{tree}`]),
  ]);
  if (reviewedTree !== releaseTree)
    fail(
      "Reviewed version PR head and release merge do not have the same tree",
    );
  return { reviewedSha: reviewed, releaseSha: sha, tree: releaseTree };
}

const CLI_LOADED_FILE = /^(vercel\.(ts|mts|js|mjs|cjs)|\.env.*)$/;

async function assertNoCliLoadedFiles(root: string) {
  const loaded = (await fs.readdir(root))
    .filter((name) => CLI_LOADED_FILE.test(name) && name !== ".env.example")
    .sort();
  if (loaded.length > 0)
    fail(
      `Release candidate contains files the Vercel CLI would run or load with the deploy token: ${loaded.join(", ")}`,
    );
}

export async function stage() {
  const sha = exactSha(required("RELEASE_SHA"), "Release SHA");
  const releaseMode = required("RELEASE_MODE");
  if (!["normal", "normal-retry", "hotfix"].includes(releaseMode))
    fail("Unsupported release mode");
  const authorization = process.env.RELEASE_AUTHORIZATION
    ? json<Authorization>(
        process.env.RELEASE_AUTHORIZATION,
        "manual release authorization",
      )
    : undefined;
  if (authorization || process.env.GITHUB_EVENT_NAME === "workflow_dispatch")
    validateReleaseAuthorization(authorization, sha);
  const controllerSha = exactSha(
    required("CONTROLLER_SHA"),
    "Trusted controller SHA",
  );
  if ((await command("git", ["rev-parse", "HEAD"])) !== sha)
    fail("Checkout is not the exact authorized release SHA");
  await assertNoCliLoadedFiles(process.cwd());
  const reviewedSource = await reviewedSourceMapping(sha, authorization);
  const domains = await stagingDomains();
  const baseline = await currentAlias();
  if (process.env.EXPECTED_BASELINE_SHA) {
    assertBaseline(baseline, {
      deploymentId: required("EXPECTED_BASELINE_DEPLOYMENT"),
      updatedAt: required("EXPECTED_BASELINE_UPDATED_AT"),
      sha: exactSha(
        required("EXPECTED_BASELINE_SHA"),
        "Authorized baseline SHA",
      ),
    });
  }
  await assertAncestor(
    baseline.sha,
    sha,
    "Authorized release SHA does not contain the deployed production source",
  );
  const result = json<{
    id?: string;
    url?: string;
    deployment?: { id: string; url: string };
  }>(
    await command(
      "pnpm",
      [
        "dlx",
        "vercel@61.1.0",
        "deploy",
        "--prod",
        "--skip-domain",
        "--yes",
        "--json",
        "--cwd",
        process.cwd(),
        "--token",
        required("VERCEL_TOKEN"),
        "--meta",
        `releaseSha=${sha}`,
        "--meta",
        `releaseBaseline=${baseline.deploymentId}`,
      ],
      {
        cwd: path.dirname(fileURLToPath(import.meta.url)),
        env: {
          ...process.env,
          VERCEL_PROJECT_ID: required("VERCEL_PROJECT_ID"),
          VERCEL_ORG_ID: required("VERCEL_ORG_ID"),
        },
      },
    ),
    "Vercel deploy output",
  );
  const candidateId = result.id || result.deployment?.id;
  const candidateUrl = result.url || result.deployment?.url;
  if (!candidateId || !candidateUrl)
    fail("Vercel deploy output did not include candidate identity");
  const candidate = await deployment(candidateId);
  validateCandidate(candidate, candidateId, sha, domains);
  assertBaseline(await currentAlias(), baseline);
  const output: ReleaseState = {
    stateVersion: RELEASE_STATE_VERSION,
    candidateId: candidate.id,
    sha,
    controllerSha,
    projectId: required("VERCEL_PROJECT_ID"),
    productionAlias: hostname(required("PRODUCTION_ALIAS"), "Production alias"),
    releaseRunId: positiveInteger(required("GITHUB_RUN_ID"), "Release run ID"),
    releaseRunAttempt: positiveInteger(
      process.env.GITHUB_RUN_ATTEMPT || "1",
      "Release run attempt",
    ),
    releaseMode,
    baseline,
    ...(reviewedSource && { reviewedSource }),
    ...(authorization && { authorization }),
  };
  await appendOutputs({
    candidate_id: output.candidateId,
    baseline: baseline.deploymentId,
    sha,
  });
  await writeState(required("RELEASE_STATE_FILE"), output);
  process.stdout.write(`${JSON.stringify(output)}\n`);
}

export async function recordSourceQA() {
  const state = await loadState();
  validateConfiguredPlatform(state);
  state.sourceQA = await issueSourceQAReceipt(state);
  await writeState(required("RELEASE_STATE_FILE"), state);
}

export async function checkPathClassification() {
  const headSha = await command("git", ["rev-parse", "HEAD"]);
  const base = await command("git", [
    "merge-base",
    exactSha(required("BASE_SHA"), "Base SHA"),
    headSha,
  ]);
  const { unclassifiedPaths } = await persistedContractChanges({
    baseline: { sha: base },
    sha: headSha,
  });
  if (unclassifiedPaths.length > 0)
    fail(
      `Release cannot classify these paths for production-data compatibility: ${unclassifiedPaths.join(", ")}. ` +
        "Add a pattern to KNOWN_UNRELATED_PATTERNS or PERSISTED_CONTRACT_PATTERNS in scripts/release-controls/core.ts.",
    );
}

export async function planRecoveryCompatibility() {
  const state = await loadState();
  validateConfiguredPlatform(state);
  const plan = await recoveryCompatibilityPlan(state);
  await appendOutputs({ required: String(plan.required) });
}
