import fs from "node:fs/promises";
import {
  assertAncestor,
  appendOutputs,
  assertExistingTagSha,
  command,
  currentAlias,
  exactSha,
  fail,
  github,
  json,
  releaseOwnerContext,
  remoteTagTarget,
  required,
  shaAt,
  verifyHotfixMetadata,
  type Inventory,
  type PackageVersion,
  type PullRequest,
} from "./core.ts";

type CheckRun = {
  name: string;
  started_at?: string;
  created_at?: string;
  head_sha: string;
  app?: { id: number };
  status: string;
  conclusion: string;
};
type CommitStatus = {
  context: string;
  updated_at?: string;
  created_at?: string;
  url: string;
  creator?: { id: number; login: string; type: string };
  state: string;
};
type CheckEvidence = {
  sha: string;
  pr: PullRequest;
  repository: string;
  checkRuns: CheckRun[];
  statuses: CommitStatus[];
};
type ReviewEnvironment = {
  protection_rules?: { type: string; reviewers?: unknown[] }[];
};

const PUSH_LOOKUP_ATTEMPTS = 12;
const PUSH_LOOKUP_DELAY_MS = 5_000;

function validateRequiredChecks(
  sha: string,
  checkRuns: CheckRun[],
  statuses: CommitStatus[],
  repository: string,
) {
  const latestVerify = checkRuns
    .filter((run) => run.name === "Verify")
    .sort(
      (a, b) =>
        Date.parse(b.started_at || b.created_at || "") -
        Date.parse(a.started_at || a.created_at || ""),
    )[0];
  if (
    !latestVerify ||
    latestVerify.head_sha !== sha ||
    Number(latestVerify.app?.id) !== 15368 ||
    latestVerify.status !== "completed" ||
    latestVerify.conclusion !== "success"
  ) {
    fail(
      "Latest Verify check on the PR head is not a successful run from GitHub Actions",
    );
  }
  const latestVercel = statuses
    .filter((status) => status.context === "Vercel")
    .sort(
      (a, b) =>
        Date.parse(b.updated_at || b.created_at || "") -
        Date.parse(a.updated_at || a.created_at || ""),
    )[0];
  if (
    !latestVercel ||
    latestVercel.url !==
      `https://api.github.com/repos/${repository}/statuses/${sha}` ||
    latestVercel.creator?.id !== 35613825 ||
    latestVercel.creator?.login !== "vercel[bot]" ||
    latestVercel.creator?.type !== "Bot" ||
    latestVercel.state !== "success"
  ) {
    fail("Latest Vercel commit status on the PR head is not successful");
  }
}

function validateAuthorization({
  sha,
  pr,
  expectedAuthor,
  repository,
  checkRuns,
  statuses,
}: CheckEvidence & { expectedAuthor: string }) {
  validateVersionPr(pr, expectedAuthor, repository);
  if (pr.state !== "closed" || !pr.merged || pr.merge_commit_sha !== sha)
    fail("Version PR must be merged at this exact commit");
  validateRequiredChecks(pr.head.sha, checkRuns, statuses, repository);
}

function validateHotfixPr({
  pr,
  sha,
  repository,
  checkRuns,
  statuses,
}: CheckEvidence) {
  if (
    pr.base.ref !== "main" ||
    pr.base.repo?.full_name !== repository ||
    !pr.head.ref?.startsWith("hotfix/") ||
    pr.head.repo?.full_name !== repository
  ) {
    fail("Hotfix PR must use a same-repository hotfix/* branch targeting main");
  }
  if (pr.head.sha !== sha || pr.merged || pr.draft || pr.state !== "open") {
    fail(
      "Hotfix PR must remain open, unmerged, and point at the exact authorized SHA",
    );
  }
  validateRequiredChecks(sha, checkRuns, statuses, repository);
}

function validateVersionPr(
  pr: PullRequest,
  expectedAuthor: string | undefined,
  repository: string,
) {
  if (
    !expectedAuthor ||
    pr.base.ref !== "main" ||
    pr.base.repo.full_name !== repository
  ) {
    fail("Version PR must target this repository main branch");
  }
  if (
    pr.user?.login !== expectedAuthor ||
    pr.head.ref !== "changeset-release/main" ||
    pr.head.repo?.full_name !== repository
  ) {
    fail("Version PR author and same-repository head branch are not trusted");
  }
  if (pr.title !== "release: update versions")
    fail("Version PR title does not match");
}

function validateReviewEnvironment(environment: ReviewEnvironment) {
  if (
    !environment.protection_rules?.some(
      (rule) => rule.type === "required_reviewers" && rule.reviewers?.length,
    )
  ) {
    fail("Production candidate QA environment has no required reviewers");
  }
}

async function assertRemoteBaselineTag(sha: string, version: string) {
  const tag = `v${version}`;
  const output = await command("git", [
    "ls-remote",
    "origin",
    `refs/tags/${tag}`,
    `refs/tags/${tag}^{}`,
  ]);
  assertExistingTagSha(remoteTagTarget(output, tag), sha, tag);
}

async function verifyMetadataOnly(base: string, head: string) {
  const status = await command("git", [
    "diff",
    "--name-status",
    "--no-renames",
    `${base}...${head}`,
  ]);
  const files = status
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t"));
  if (files.length === 0) fail("Version PR has no changes");
  let versionFiles = 0;
  let changelogFiles = 0;
  let consumedChangesets = 0;
  for (const [change, file] of files) {
    const path = file!;
    if (
      /^(?:package\.json|packages\/[^/]+\/package\.json)$/.test(path) &&
      change === "M"
    ) {
      const before = json<Partial<PackageVersion>>(
        await shaAt(base, path),
        path,
      );
      const after = json<Partial<PackageVersion>>(
        await shaAt(head, path),
        path,
      );
      const beforeVersion = before.version;
      const afterVersion = after.version;
      if (!beforeVersion || !afterVersion || beforeVersion === afterVersion)
        fail(`Invalid version change in ${path}`);
      delete before.version;
      delete after.version;
      if (JSON.stringify(before) !== JSON.stringify(after))
        fail(`Non-version package metadata changed in ${path}`);
      versionFiles += 1;
    } else if (
      /^(?:packages\/[^/]+\/)?CHANGELOG\.md$/.test(path) &&
      change === "M"
    ) {
      changelogFiles += 1;
    } else if (
      path.startsWith(".changeset/") &&
      path.endsWith(".md") &&
      change === "D"
    ) {
      consumedChangesets += 1;
    } else {
      fail(`Release PR contains a non-metadata change: ${change} ${path}`);
    }
  }
  if (!versionFiles || !changelogFiles || !consumedChangesets) {
    fail(
      "Release PR must change package versions and changelogs and consume at least one changeset",
    );
  }
}

async function fetchCheckEvidence(sha: string) {
  const [checks, statuses, environment] = await Promise.all([
    github<Inventory<{ check_runs: CheckRun[] }>>(
      `commits/${sha}/check-runs?per_page=100`,
    ),
    github<CommitStatus[]>(`commits/${sha}/statuses?per_page=100`),
    github<ReviewEnvironment>("environments/production-release-review"),
  ]);
  return { checkRuns: checks.check_runs, statuses, environment };
}

async function validateMergedVersionPr(
  pullRequest: number | string,
  sha: string,
) {
  const pr = await github<PullRequest>(`pulls/${pullRequest}`);
  const { checkRuns, statuses, environment } = await fetchCheckEvidence(
    pr.head.sha,
  );
  validateAuthorization({
    sha,
    pr,
    expectedAuthor: required("RELEASE_BOT_LOGIN"),
    repository: required("GITHUB_REPOSITORY"),
    checkRuns,
    statuses,
  });
  const [, parent, ...rest] = (
    await command("git", ["rev-list", "--parents", "-n", "1", sha])
  ).split(" ");
  if (rest.length !== 1)
    fail(
      "Version PR must land as a merge commit; a squash or rebase landing cannot be released. Open a new version PR and merge it with a merge commit",
    );
  if (rest[0] !== pr.head.sha)
    fail(
      `Version PR head ${pr.head.sha} is not the merge's second parent; open a new version PR`,
    );
  await verifyMetadataOnly(parent!, sha);
  validateReviewEnvironment(environment);
}

async function mergedPullsForPush(sha: string) {
  for (let attempt = 1; ; attempt++) {
    const pulls = (await github<PullRequest[]>(`commits/${sha}/pulls`)).filter(
      (pr) => pr.merged_at && pr.merge_commit_sha === sha,
    );
    if (pulls.length || attempt === PUSH_LOOKUP_ATTEMPTS) return pulls;
    await new Promise((resolve) => setTimeout(resolve, PUSH_LOOKUP_DELAY_MS));
  }
}

export async function authorize() {
  const sha = exactSha(required("GITHUB_SHA"), "Pushed SHA");
  if (
    required("GITHUB_EVENT_NAME") !== "push" ||
    required("GITHUB_REF") !== "refs/heads/main"
  )
    fail("Automatic release only starts from a push to main");
  const pulls = await mergedPullsForPush(sha);
  if (!pulls.length)
    fail(
      "No merged pull request found for this push; the release owner dispatches normal-retry with the version PR number and merge SHA",
    );
  if (pulls.length > 1)
    fail("More than one merged pull request matches this push; stop");
  const pr = pulls[0]!;
  if (
    pr.head.ref !== "changeset-release/main" ||
    pr.head.repo?.full_name !== pr.base.repo?.full_name
  ) {
    await appendOutputs({ release: false });
    process.stdout.write(
      `${JSON.stringify({ release: false, reason: "Push did not merge the version PR; no release needed" })}\n`,
    );
    return;
  }
  const owner = required("RELEASE_OWNER_LOGIN");
  if (
    required("GITHUB_ACTOR") !== owner ||
    required("GITHUB_TRIGGERING_ACTOR") !== owner
  )
    fail(
      "Only the release owner's merge starts a release; the release owner dispatches normal-retry for this version PR",
    );
  await validateMergedVersionPr(pr.number, sha);
  await appendOutputs({ release: true, sha });
  process.stdout.write(
    `${JSON.stringify({ sha, version: json<PackageVersion>(await shaAt(sha, "package.json"), "package.json").version })}\n`,
  );
}

export async function authorizeRetry() {
  const { owner, runId } = releaseOwnerContext();
  const pullRequest = required("RELEASE_PR_NUMBER");
  if (!/^\d+$/.test(pullRequest))
    fail("Release PR must be a pull request number");
  const sha = exactSha(required("RELEASE_SHA"), "Release SHA");
  const controller = exactSha(required("CONTROLLER_SHA"), "Controller SHA");
  if ((await command("git", ["rev-parse", "HEAD"])) !== controller)
    fail("Retry checkout does not match the trusted controller SHA");
  await assertAncestor(
    sha,
    controller,
    "Retry controller does not contain the authorized release",
  );
  await validateMergedVersionPr(pullRequest, sha);
  const authorization = {
    owner,
    runId,
    pullRequest,
    sha,
    mode: "normal-retry",
  };
  await appendOutputs({
    sha,
    release_authorization: JSON.stringify(authorization),
  });
  process.stdout.write(
    `${JSON.stringify({ sha, version: json<PackageVersion>(await shaAt(sha, "package.json"), "package.json").version, authorization })}\n`,
  );
}

export async function authorizeHotfix() {
  const { owner, runId } = releaseOwnerContext();
  const pullRequest = required("HOTFIX_PR_NUMBER");
  if (!/^\d+$/.test(pullRequest))
    fail("HOTFIX_PR_NUMBER must be a pull request number");
  const sha = exactSha(required("RELEASE_SHA"), "Hotfix SHA");
  const pr = await github<PullRequest>(`pulls/${pullRequest}`);
  const { checkRuns, statuses, environment } = await fetchCheckEvidence(sha);
  validateHotfixPr({
    pr,
    sha,
    repository: required("GITHUB_REPOSITORY"),
    checkRuns,
    statuses,
  });
  validateReviewEnvironment(environment);
  const baseline = await currentAlias();
  await assertAncestor(
    baseline.sha,
    sha,
    "Hotfix SHA does not descend from the deployed production source",
  );
  const integration = exactSha(pr.base.sha, "Hotfix PR integration SHA");
  const shared = await command("git", [
    "merge-base",
    "--all",
    sha,
    integration,
  ]);
  for (const commit of shared.split("\n")) {
    await assertAncestor(
      commit,
      baseline.sha,
      "Hotfix SHA includes unreleased integration history",
    );
  }
  const metadata = await verifyHotfixMetadata(baseline.sha, sha);
  await assertRemoteBaselineTag(baseline.sha, metadata.basePackage.version);
  const authorization = { owner, runId, pullRequest, sha, mode: "hotfix" };
  await appendOutputs({
    sha,
    baseline_deployment: baseline.deploymentId,
    baseline_updated_at: baseline.updatedAt,
    baseline_sha: baseline.sha,
    release_authorization: JSON.stringify(authorization),
  });
  process.stdout.write(
    `${JSON.stringify({ sha, version: metadata.repairPackage.version, baseline, authorization })}\n`,
  );
}

export async function validateOpenVersionPr() {
  const event = json<{ pull_request?: { number: number }; action: string }>(
    await fs.readFile(required("GITHUB_EVENT_PATH"), "utf8"),
    "GitHub event",
  );
  const prNumber = event.pull_request?.number;
  if (!prNumber || event.action === "closed")
    fail("Expected an open version pull request event");
  const pr = await github<PullRequest>(`pulls/${prNumber}`);
  if (pr.state !== "open" || pr.merged)
    fail("Version PR metadata validation only accepts open PRs");
  validateVersionPr(
    pr,
    process.env.RELEASE_BOT_LOGIN,
    required("GITHUB_REPOSITORY"),
  );
  await verifyMetadataOnly(pr.base.sha, pr.head.sha);
  process.stdout.write(
    `${JSON.stringify({ valid: true, pullRequest: pr.number })}\n`,
  );
}
