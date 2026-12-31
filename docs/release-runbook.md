# Release operations

[release-contract.md](release-contract.md) owns configuration, authorization, deployment boundaries and rollback policy; this document owns recurring operating steps, not a second copy of those rules.

## Before a release

1. Confirm the approved GitHub secrets/variables and protected environments in the release contract. CI credentials belong in GitHub, not `.env.local` or `.env.example`; verify actual repository/project/team scope without printing secrets. Recheck reviewers and access when configuration changes.
2. Read the current production deployment ID, immutable URL, source SHA and tag. Unknown source identity is a stop, not a reason to invent a baseline.
3. Inspect any existing production run before starting another. Promotion and finalization share a lock that QA waits do not hold. Do not cancel an ambiguous promote or bypass approval for an urgent repair; stale candidates still fail baseline checks.

## Normal release

1. Inspect `changeset-release/main`, title `release: update versions`, its bot identity and latest required checks. Main pushes with pending changesets prepare it automatically when release automation is enabled. Without a new push, use `gh workflow run changesets.yml --ref main`; this prepares versions only, not release authorization.
2. Inspect `pnpm changeset status` and the latest version PR. The developer merges or explicitly authorizes the Agent to merge it; that merge fixes the release source SHA. Later main commits do not replace this candidate. There is no scheduled automatic merge.
3. The release owner's merge starts `production-release.yml` as a push to `main`; a push that merged any other PR ends without a release. If the run fails or someone else merged, the owner dispatches it from `main`: `mode=normal-retry`, `pull_request` set to the merged version PR number and `sha` to its full merge SHA.
4. Actions stage, recheck the baseline under the lock, promote and run the production smoke. The release contract's post-promotion acceptance rule decides whether the run finalizes by itself or waits at the protected gate; when it waits, the reviewer performs the live checks that rule names at the formal alias.
5. Verify the final deployment/source SHA, exact-SHA tag and GitHub Release. Failed or pending QA is not release success. Record the run evidence on the operational issue.

A retry uses the fresh run's candidate and gate; do not rerun an old controller or bump the app version just to retry deployment.

## After a failed release

1. Read the run's failure summary. When no attempt of the run promoted anything, or only `finalize-release` failed after acceptance, do not roll back; fix the cause and dispatch `normal-retry`.
2. When `Classify production smoke` failed and the version's tag and Release exist, it was accepted: do not roll back. Without them, read the `Production smoke` job log; the job can be green although a check in it failed. If a check failed, continue with the next step; a failed session check with its skipped team check does not count ([smoke session](#smoke-session)). Otherwise leave production as it is and dispatch `normal-retry`.
3. Otherwise, or when step 2 leads here, confirm the formal alias still serves this run's candidate, then use Instant Rollback in the Vercel dashboard or `vercel rollback`. The Hobby plan reaches only the [previous production deployment](https://vercel.com/docs/instant-rollback); after a retry that may be an unaccepted attempt at the same release, so fix forward then.
4. A rollback turns off automatic production domain assignment; check what the alias serves before the next release.

## Smoke session

The smoke test uses a Google test account's real session, exported as Playwright `storageState` (the Better Auth session cookie only) and kept as the `SMOKE_STORAGE_STATE` secret of the `production-smoke` environment. A scheduled keepalive extends it every 3 days; GitHub's failure notification for that workflow means the session is no longer valid. A release run that reports a smoke infrastructure failure has either a failed session check or no smoke report at all (runner or install failure); the Production smoke job log tells which, and only the first needs a re-login.

Diagnose production smoke failures from the job log and keep traces, videos and screenshots out of CI artifacts because they may contain session data.

The smoke suite requires `PRODUCTION_ALIAS`, `AUTH_GOOGLE_ID`, `SMOKE_STORAGE_STATE`, `SMOKE_USER_EMAIL` and `SMOKE_TEAM_ID`; a missing value fails the test that needs it. The production release sets `PLAYWRIGHT_JSON_OUTPUT_NAME` to `${{ runner.temp }}/smoke-report.json` so Playwright's JSON reporter writes its report there; `node scripts/release-controls.ts summarize-smoke` reads that file through `SMOKE_REPORT_FILE`. When `PLAYWRIGHT_JSON_OUTPUT_NAME` is unset, the JSON reporter writes to stdout.

Re-login and refresh:

1. Sign in to the formal production site as the test account in a clean browser profile, using the real Google flow.
2. Export `storageState` (for example with `npx playwright codegen --save-storage=state.json https://<production alias>`), keep only the `better-auth.session_token` cookie and the suite injects it as a session cookie, so its expiry does not matter.
3. Replace the `SMOKE_STORAGE_STATE` secret in the `production-smoke` environment, delete the local file, and dispatch the keepalive workflow from `main` to confirm it passes.

A run stopped at the manual gate by an infrastructure failure is accepted normally; refresh the secret afterwards when the session check was the cause. Re-login does not need a release.

## Revoking a leaked smoke session

The session secret is a bearer credential for the test account only: a read-only member of the test team, with no write rights elsewhere. If it may have leaked (printed in a log, an artifact, a screenshot or a shared file):

1. Delete the leaked session from the production database, not the test one: in the `sessions` collection remove the document whose `token` equals the cookie value up to its first `.` (URL-decoded). If the token is unknown, delete every document with the test account's `userId`.
2. Perform the re-login procedure above to create and store a new session. Confirm the old cookie now fails `get-session`.
3. Rotate the production `BETTER_AUTH_SECRET` only when the signing secret itself may be exposed, since cookie signatures could then be forged for any user. Rotation signs every user out and needs a production redeploy, so treat it as an incident and not as routine cleanup.

## Test site password sign-in

The cloud agent can use the test site's ordinary email/password sign-in without handing over a browser session. Google sign-in remains available. Email/password registration is disabled on the deployed site, and the sign-in option is enabled only if the build opts in, the Vercel project's production alias is `volleybro-test.vercel.app`, Better Auth's configured origin is that test site, and the connected database is named `test`. The server accepts only the dedicated configured test email. The formal project never opts in.

Before activation, the owner verifies the test database credential is limited to the `test` database and that the test and production auth secrets differ. Choose a new dedicated account address, not an existing Google account or an address with pending invitations. On the trusted owner computer, with the scoped test-database `MONGODB_URI` and `TEST_SITE_USER_EMAIL` available to the process, run `pnpm test-account:provision` interactively. It refuses any other database, an existing user, or a pending invitation; it uses Better Auth's normal account creation without signing in and prompts for a password without echo. It does not print credentials or issue a session. Do not use a production credential or send the password through chat, GitHub, a broker, or a log. Use a supported password vault or secure browser sign-in for the dedicated account.

Only after the owner approves activation, configure `NEXT_PUBLIC_TEST_EMAIL_SIGN_IN=true` and the same `TEST_SITE_USER_EMAIL` in the **test** project's Production target, confirm Vercel's project system variables are exposed, and deploy the reviewed candidate. Do not set these in the formal project. Test the ordinary sign-in UI and wrong-password rejection using the dedicated account without printing any session data. Test Google remains available on the test deployment; a formal release affecting auth still requires the existing manual production Google acceptance gate. Verify a fresh browser can sign in through the supported credential flow and disclose any owner approval requirement. Do not remove the legacy session workflow until the replacement and scheduled testing are accepted.

## Test site session

Legacy temporary handover, retained until the password sign-in replacement is verified: a cloud agent signs in to [`volleybro-test`](#test-project-deployment) with the session of a test account. [`test-site-session.yml`](../.github/workflows/test-site-session.yml) hands it over encrypted: the agent posts, as the repository owner, a comment on the issue it was told to use, with `/test-site-session` as the first line and the PEM certificate below it. No keepalive runs, so the session ends after 7 days without use; the workflow then reports that `get-session` did not return the test account.

Create or replace the secrets:

1. Before the first secret or comment, create the `test-site-session` environment and limit its deployment branches to `main`. GitHub creates a missing environment without any protection when a run first names it.
2. When replacing a session that still works, revoke it first, as described below: the stored value cannot be read back afterwards.
3. Sign in to the test site as the test account in a clean browser profile. Copy the value of the `__Secure-better-auth.session_token` cookie only, still URL-encoded as the browser shows it, then close the profile without signing out, which would end the session.
4. Run `gh secret set TEST_SITE_SESSION_TOKEN --env test-site-session` and `gh secret set TEST_SITE_USER_EMAIL --env test-site-session` (the account's address), and paste each value at the prompt. Both are environment secrets: a variable is not masked in the public logs.

To revoke the session, delete it as in the first step of [Revoking a leaked smoke session](#revoking-a-leaked-smoke-session), but in the `test` database. A browser that holds the cached session cookie can look signed in for 5 more minutes.

## Clean test-site data

After UI tests, remove their old data from the `test` database on the developer's computer. Stop UI tests and wait for all writes to finish before using `--delete`. Set `MONGODB_URI` to the test database connection in `.env.local` or the environment, and set `TEST_SITE_USER_EMAIL` to the test account in `.env.local`. The script refuses a database not named `test` and never prints the address or connection string.

```sh
node scripts/clean-test-data.ts
node scripts/clean-test-data.ts --delete
```

The first command lists teams, counts and reasons without writing. Review the list; the first real deletion needs the developer's consent. The second deletes eligible teams and their players and matches. It keeps teams linked to another account, teams without a linked account, and teams with activity in the last three days. Use `--older-than 7d` to change the age or `--older-than 0d` to include recent teams. Users, accounts and sessions remain. Each team is deleted in a transaction, so after interruption run the report again and resume.

## Test project deployment

Confirm the deployment project is the unprotected `volleybro-test`, not the formal `volleybro` project. Use the globally installed Vercel CLI when available; fall back to `pnpm dlx vercel` only when it is absent. Confirm authentication before deploying; `--prod` selects the test project's Production target, not the formal site's project.

The site holds one PR at a time. Before replacing another PR's build, confirm that the developer has finished testing it. Deploy from a clean worktree at the PR head, and record the PR number and head in the deployment:

```sh
PR=<number>
HEAD_SHA=$(git rev-parse HEAD) &&
  test -z "$(git status --porcelain)" &&
  test "$HEAD_SHA" = "$(gh pr view "$PR" --json headRefOid --jq .headRefOid)" && {
  if command -v vercel >/dev/null 2>&1; then
    set -- vercel
  else
    set -- pnpm dlx vercel
  fi
  "$@" --prod --yes --project volleybro-test --meta "pr=$PR" --meta "revision=$HEAD_SHA"
}
```

Set `DISALLOW_INDEXING=true` on the test project to send `X-Robots-Tag: noindex, nofollow`; a `robots.txt` disallow would prevent crawlers from reading the noindex header.

Do not fall back after an installed CLI fails: resolve authentication or deployment errors instead. Confirm the deployment succeeded, then hand out `https://volleybro-test.vercel.app`, never the org-suffixed alias, which redirects to SSO.

## Dependency maintenance

Follow [maintenance-policy.md](maintenance-policy.md) for schedules and Agent collaboration. Treat graph coverage, alert visibility and native updater compatibility as separate proofs; local SBOM generation or upload success alone is insufficient. Keep the relevant automation flag false when its proof fails or is unavailable. New workspaces require submission mapping and graph read-back.
