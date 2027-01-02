# Release contract

This file is VolleyBro's canonical release policy: what must hold for code to reach production, who may decide each step, and what may be undone. [`WORKFLOW.md`](../WORKFLOW.md) links here and owns the delivery lifecycle up to merge. [`release-runbook.md`](release-runbook.md) owns the operating steps and does not repeat these rules. The release controller (`scripts/release-controls.ts` and `scripts/release-controls/`) and `.github/workflows/production-release.yml` implement and verify the rules; where a rule is a mechanical check, it names the module that enforces it, and that module's tests and failure messages describe the check in full ([coding standards](../CODING_STANDARDS.md#delivery-checks)).

## Principles

- **Integration is not release.** `main` is the sole permanent integration trunk; there is no permanent production branch. Production is an explicitly selected deployment of an authorized, immutable revision, never the branch tip. Integration and production keep distinct deployment configuration. A moving branch cannot tell what production runs, so maintainers keep a reliable mapping from production to its deployed revision.
- **Release QA proves source and environment separately.** CI's required checks on the version PR prove the source. Candidate read-back proves what was staged. Only the live site proves production authentication: a Preview never certifies production OAuth, so an OAuth failure may first show after promotion. A tag and Release are published only after live acceptance.
- **Human cost first, agent cost second.** Do not duplicate CI or ask for manual functional retesting when sufficient evidence already exists.

## Authorization

- A normal release uses the rolling `changeset-release/main` version PR with title `release: update versions`. Its merge authorizes its fixed merge SHA, containing all integrated work up to that revision; later `main` commits do not replace it. The authorization covers all of `main` integrated at the merge. The `main` ruleset requires `Verify`, `Vercel – volleybro`, `PR metadata` and an up-to-date branch, so CI checks the merged tree on the pull request; the release does not check it again.
- The version bot uses a PAT/App-backed `RELEASE_TOKEN`, so PR checks actually run; `RELEASE_BOT_LOGIN` must match that token's authenticated author. `Verify` and `Vercel – volleybro` must pass on the latest authorized PR revision. Vercel's preview build is not production smoke.
- The release owner's merge of the version PR starts the run as a push to `main`, so the main-only production QA environment accepts it. A push that merged any other PR ends without a release. A missing or ambiguous PR, a non-owner merge, a version PR that did not land as a merge commit (squash or rebase), a merge whose second parent is not the PR head GitHub reports, or failed validation fails the run, push and `normal-retry` alike, before anything is staged.
- To retry a failed run, or to release after a non-owner merge, the release owner dispatches `production-release.yml` on trusted `main` with mode `normal-retry`, the merged version PR number and its exact merge SHA. The same dispatch retries after a release-controller-only correction. This is a fresh run, not a new application version: a controller-only correction with no app impact needs no Changeset. Never replace the controller or state in an old run.
- An urgent repair is an ordinary pull request to `main`. The next version pull request releases it together with everything already merged.

Invariants:

- The version PR is identified by API, never by commit message or branch name alone; the title exception validates author identity, same-repository base/head and a metadata-only diff. Push and dispatch share one validation of identity, metadata-only diff and required checks, and required checks come from trusted providers. (`authorize.ts`: `mergedPullsForPush`, `validateMergedVersionPr`, `validateVersionPr`, `verifyMetadataOnly`, `validateRequiredChecks`)
- A dispatch's controller contains the authorized merge by ancestry. The push path needs no ancestry check: its controller is the pushed commit's first parent, the trusted `main` before the merge. (`authorize.ts` `authorizeRetry`; `core.ts` `assertAncestor`)
- On push and dispatch alike, every job that stages, promotes, creates a tag or publishes requires the release owner as both the original and the rerun actor. A dispatch also has an authorization artifact that binds the owner, run ID, PR and source SHA, and each of those jobs revalidates it. (`core.ts`: `assertReleaseRun`, `validateReleaseAuthorization`)

## Configuration

Release automation stays disabled until platform read-back succeeds. Configuration belongs to GitHub repository variables, secrets and protected environments, not committed credentials. Enable `RELEASE_AUTOMATION_ENABLED` only after the cutover rehearsal, required-reviewer setup and project-scoped credential authorization. Do not transfer a developer's local Vercel credential into CI without their approval.

| GitHub configuration                            | Purpose                                                                                                                                             |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RELEASE_TOKEN` secret                          | PAT/App identity for version PRs, which need to trigger CI, and release publication; authorization reads use job-scoped `GITHUB_TOKEN`              |
| `VERCEL_TOKEN` secret                           | Explicitly authorized CI access to the deployment project; the authorization job never receives it; never copied silently from local authentication |
| `RELEASE_BOT_LOGIN` variable                    | Exact authenticated version PR author                                                                                                               |
| `RELEASE_OWNER_LOGIN` variable                  | Exact human owner whose merge, retry and rerun may release; missing value fails closed                                                              |
| `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID` variables | Bind CLI/API operations to the inventoried Vercel project and team                                                                                  |
| `PRODUCTION_ALIAS` variable                     | Formal production hostname                                                                                                                          |
| `RELEASE_AUTOMATION_ENABLED` variable           | Enables version preparation and release together; keep unset/false until the required release controls are verified.                                |
| `production-release-review` environment         | Required reviewers, only when the post-promotion rule needs the manual gate                                                                         |
| `production-smoke` environment                  | Main-only; holds the smoke session secret, never the Vercel token                                                                                   |
| `AUTH_GOOGLE_ID`, `SMOKE_TEAM_ID` variables     | Expected OAuth client id and read-only test team id                                                                                                 |
| `SMOKE_USER_EMAIL` secret                       | Smoke test account email, set on the `production-smoke` environment                                                                                 |
| `SMOKE_STORAGE_STATE` secret                    | The smoke test account's exported session, set on the `production-smoke` environment                                                                |

The Vercel project's Root Directory stays `./`, because `stage` checks only the checkout root for files the Vercel CLI would run or load.

## Environments and data

- Daily `main` pushes deploy no app release; only the Storybook catalog and the Blueprint renderer update. Native Git deployment of `main` is disabled in `vercel.json`, so an ordinary merge cannot move the production domain. PR previews and the fixed manual `volleybro-test.vercel.app` environment remain available ([deploying it](release-runbook.md#test-project-deployment)).
- `ignoreCommand` in `vercel.json` may skip only a deployment whose `VERCEL_ENV` is `preview`, so a release candidate and `volleybro-test` always build. A preview is skipped when everything its branch changes since `main` is under `docs/`, `blueprint/`, `.changeset/` or `.github/`, or is a Markdown file in the root (`APP_BUILD_IGNORES` in [`scripts/build-inputs.ts`](../scripts/build-inputs.ts)); the skipped build still reports the `Vercel – volleybro` check as successful.
- Production uses the Atlas `production` database and its scoped DB user; previews, Development and `volleybro-test` use `test` through a separate DB user scoped to that database. Each environment has its own auth secret. The formal site stays Google-only. Only the explicit test-project build may opt in to the designated test account’s normal email/password sign-in, with public registration disabled; the server verifies the project, origin and connected database before enabling it. Provisioning and activation are owner-controlled ([test site password sign-in](release-runbook.md#test-site-password-sign-in)), and never use a production credential.
- Integration tests keep their isolated `mongodb-memory-server` replica set. Never reset the shared test database for a PR.
- Run any data migration from a developer machine with a dedicated credential in `MIGRATION_MONGODB_URI`; the application must never read that credential.

## Candidate and promotion

- A release stages production configuration with `--prod --skip-domain` and reruns no source suite: CI on the pull request owns that.
- Before promote, Vercel API read-back proves candidate readiness, identity, production target, protection and baseline; no unauthenticated candidate HTTP probe or OAuth bypass is required. See [CLI Skip Domain](https://vercel.com/docs/cli/deploy#skip-domain) and [Standard Protection](https://vercel.com/docs/deployment-protection#standard-protection).
- Promotion and finalization share a job-level production lock; human QA waits do not hold it. Production queues use GitHub's `queue: max` with cancellation disabled. (`production-release.yml` `concurrency`)
- The production alias baseline is rechecked inside the lock; a changed baseline invalidates the candidate. (`promote.ts` `promote`)
- Only after acceptance, and with the live alias still on the candidate, are an exact-SHA tag and a GitHub Release created. Retries never move an existing tag. Release failure is not release success. (`finalize.ts` `finalize`; `core.ts`: `assertTagSha`, `assertExistingTagSha`)

Invariants:

- The staged tree is the reviewed tree: the version PR head, the merge's second parent, has the same Git tree as the release source. (`stage.ts` `assertReviewedTree`)
- Vercel may assign generated aliases despite `--skip-domain`, which controls custom production domain assignment. Staging and promotion require project-bound Standard Protection (`all_except_custom_domains`) and a complete project domain inventory. Only aliases Vercel marks as automatically generated and absent from that inventory are permitted; configured or unknown aliases fail closed. The formal production alias is a production domain of the bound project and keeps the recorded baseline after staging. (`core.ts`: `stagingDomains`, `validateCandidate`, `assertBaseline`)
- pnpm runs the Vercel CLI from the controller directory with `--cwd` pointing at the candidate checkout. A candidate whose root holds `vercel.{ts,mts,js,mjs,cjs}` or `.env*` (except `.env.example`) does not stage. (`stage.ts`: `stage`, `assertNoCliLoadedFiles`)
- Release state uses contract v4; older state is rejected. (`core.ts`: `RELEASE_STATE_VERSION`, `loadState`)

## Post-promotion acceptance

- The workflow runs the automated Production smoke test (see [GLOSSARY.md](../GLOSSARY.md)) against the formal alias with trusted `main` code: Google OAuth configuration, a valid test-account session and a read-only test team page, in Chromium and WebKit, bound to the promoted deployment before and after the run.
- A regression, including an alias that is not this candidate, fails the run. No approval releases it: no tag or Release is created.
- When smoke passes and the release changed no authentication, the run finalizes without a reviewer.
- A failed classification job opens no gate: the run stops with no tag or Release, and is released again only through `normal-retry`, as the [runbook](release-runbook.md#after-a-failed-release) describes.
- The `production-release-review` gate opens when smoke fails as infrastructure (the test session was already invalid, or there is no report), the release changed authentication, or that cannot be determined. The reviewer performs only a live Google sign-in with session check and the read-only team check on the formal alias, not a full functional retest. Rejecting it leaves no tag.
- Authentication changed means, since the last released tag: the runtime code of an authentication path (`core.ts` `AUTH_CONTRACT_PATTERNS`; types stripped, whitespace collapsed; an added, deleted, renamed or unstrippable file counts), a locked `better-auth` or `@better-auth/*` version, or a Vercel production `BETTER_AUTH_*`/`AUTH_GOOGLE_*` setting added or updated after the tagged commit. It also counts when a variable that production needs (`promote.ts` `REQUIRED_AUTH_ENVS`) is not a production variable of the Vercel project. Removing any other authentication variable is not detected and requires no approval.
- Independently of releases, the owner performs a full manual Google sign-in at least monthly. A pre-created session does not prove Google OAuth; smoke is read-only, covers only these three checks and does not replace full OAuth verification or end-to-end tests. No production login bypass is permitted. Session upkeep and revocation are in the [runbook](release-runbook.md#smoke-session).

Invariants: the controller classifies the smoke result and decides whether authentication changed (`promote.ts`: `smokeOutcome`, `classifySmoke`, `authChange`). The workflow's job conditions alone decide whether `finalize-release` runs.

## Rollback and data

- The workflow never changes what production serves after promotion. The release owner rolls back by hand ([runbook](release-runbook.md#after-a-failed-release)).
- Never roll back production data. When a release changed a data format, prefer fixing forward.
- Current code reads legacy-format records while any remain in production.
