# Maintenance Policy

See the [Contributing Guide](../CONTRIBUTING.md) for delivery gates and the [Testing Strategy](./testing-strategy.md) for test ownership.

## Iteration maintenance

Run once on `main` at the end of each Atelier Dev Iteration. Add findings to the issue that already owns them, or open an issue if needed. Keep only summaries and links on the maintenance issue and put Iteration-specific notes in comments.

### Repository review

Run these in order and report each finding once. Diff security review belongs to the [Pre-PR gate](../WORKFLOW.md#3-pre-pr-gate).

- [ ] **Agent-triggered** — Run `ponytail-audit` for bugs, security, load, missing test coverage, slow paths, and opportunities to delete, merge or split code.
- [ ] **Agent-triggered** — Run `ponytail-debt` to list `shortcut:` comments and flag shortcuts that meet their upgrade conditions.
- [ ] **Agent-triggered** — Sweep tests added or modified this Iteration with [`test-audit`](./agents/test-audit.md). Open a separate campaign issue only for a subsystem-wide problem.
- [ ] **Developer-triggered** — Use `git log` to find this Iteration's hot spots, run `/improve-codebase-architecture`, and grill one candidate.

### Dependency and security updates

Dependabot opens GitHub Actions version PRs every Tuesday at 09:00 Asia/Taipei. The Iteration maintenance step batches npm version updates into one PR for the root and Blueprint workspaces. Dependabot security alerts and security updates remain event-driven. See the [release runbook](./release-runbook.md#dependency-maintenance).

Dependency PRs target the default integration branch and run CI without deploying production or dispatching an agent. The developer decides when to start an agent for compatibility analysis, migration, failed CI or sensitive updates. The agent delivers a reviewed PR when safe or a decision issue when it cannot proceed safely.

- [ ] **Agent-triggered** — Check open Dependabot alerts with `gh api --paginate 'repos/{owner}/{repo}/dependabot/alerts?state=open'`. Route urgent production vulnerabilities and severe bugs through the [hotfix contract](./release-contract.md#hotfix).
- [ ] **Developer-triggered** — After review, merge CI-green Dependabot GitHub Actions minor and patch PRs and security PRs, or authorize the agent to merge them. If the Iteration batch already includes an update, review the batch as the delivery PR.
- [ ] **Agent-triggered** — Check `pnpm outdated -r`, then batch minor and patch bumps with `pnpm update -r` in one Fast path. Run `pnpm verify:all` and ensure its [Blueprint lane](../scripts/verify.ts) runs.
- [ ] **Agent-triggered** — Handle major upgrades individually under [Major version bumps](#major-version-bumps). Before any `cf` or Wrangler version change (`cf` deploys Blueprint; Wrangler deploys the Storybook Worker), read its official migration notes and run the Blueprint test and production build gates after updating the pinned workspace dependency. Use that pin instead of an unpinned `dlx` CLI. Storybook Workers Builds invokes `blueprint/node_modules/.bin/wrangler`; keep its pin in the Blueprint workspace while the build uses that path.
- [ ] **Agent-triggered** — In `pnpm-workspace.yaml`, remove overrides and dependency patches once upstream fixes the problem they work around. Remove `minimumReleaseAgeExclude` entries past the release-age window and delete the section when empty.

### External prerequisites

Return eligible work to [Intake](../WORKFLOW.md#intake). While blocked, leave a one-line update on its issue if one exists, or in the maintenance issue's comments.

- [ ] **Agent-triggered** — Check the three [TypeScript 7 convergence start conditions](https://github.com/andrewck24/volleybro/issues/817#start-conditions).
- [ ] **Agent-triggered** — When updating ESLint 10 or its plugins, check that `eslint-config-next`, `typescript-eslint` and the ESLint plugins support the selected versions.

### Release

The Iteration release is a fallback after the dependency PRs merge. Releases can happen sooner under the [release contract](./release-contract.md).

- [ ] **Agent-triggered** — Check `pnpm changeset status` and the required checks on the [version PR](./release-contract.md#authorization). Record “無新項目” when no changesets are pending.
- [ ] **Developer-triggered** — If a release is due, merge the version PR under the [release runbook](./release-runbook.md#normal-release), or explicitly authorize the agent to merge it.
- [ ] **Agent-triggered** — Follow the runbook to confirm the Production smoke test and GitHub Release.
- [ ] **Agent-triggered** — Record a summary and links for every step, or “無新項目” where applicable. Close the maintenance issue once each dependency PR has merged or has an owner.

## Major version bumps

Use a dedicated branch under the [workflow branch rules](../WORKFLOW.md#branch-and-commit-strategy). Keep feature work separate.

1. Read the official migration guide, apply all required changes, update affected setup and config, and note completed migration steps in the PR.
2. Run `pnpm test`, `pnpm typecheck`, `pnpm lint` and `pnpm build`. Resolve every failure before merging.
3. Get a second review of the diff.

## pnpm and dependency submissions

Keep pnpm's default environment and project lockfile documents and native version management. Generate dependency submissions with `pnpm sbom --lockfile-only --split`, using separate root and Blueprint manifest paths so the project graph does not overwrite the environment graph. Use the native parser and follow the [runbook's coverage and activation checks](./release-runbook.md#dependency-maintenance) after activation and before adding a workspace. Add a native split submission for each new workspace.

### pnpm version updates

`package.json`'s exact `packageManager` pin is the sole pnpm version authority. From the repo root, run `pnpm self-update <version>` with a trusted launcher that honors the pin. Let pnpm update the environment document at the start of `pnpm-lock.yaml`, leave project resolutions intact unless separately authorized, and leave other repositories alone. Run `pnpm install --frozen-lockfile` and `pnpm verify:all`. Keep version mismatches visible by avoiding `pmOnFail: ignore`.

GitHub Actions `pnpm/setup` and Vercel Corepack read the root pin. Cloudflare Workers Builds sets `SKIP_DEPENDENCY_INSTALL=1` and uses custom install and build commands that select pnpm from the same pin. The Blueprint deploy command builds the static site and uploads its assets.

## Constraints an upgrade adds to existing data

Before upgrading a schema-owning dependency, check its changelog for new indexes and constraints, even in minor releases. Check existing data against each constraint and assume lazy application unless the adapter documents otherwise. For example, Better Auth 1.7 lazily creates a unique `(issuer, accountId)` index on first write. Multiple legacy accounts missing both fields blocked the index and hence sign-in. A fresh test database passed, and the client reported an account-link error. Use production-shaped data and server logs to diagnose these failures.

Put reconciliation scripts under `scripts/migrations/` with a dry run by default and `--apply` for writes. Convert records that still belong to someone, verify that the constraint holds afterward, and make reruns idempotent. Once all environments are accounted for, delete the script and its test and record here what it did, where and when. Git history keeps the code. If no environment needs the script, delete it without running it.

The legacy account migration converted seven development records and removed one duplicate on 2026-08-30. Production held no records. The team owner migration updated six development teams and seven production teams on 2026-10-28 before 0.19.0. It audited teams, backfilled `ownerPlayerId`, demoted the owner to ADMIN and dropped `teamId_1_owner_unique`. Old and new versions expected incompatible ownership schemas, so the deploy followed immediately. Both migrations started with a dry run. The team migration's post-deploy `--apply` found no work.

The target score backfill for 0.20.0 was never run, because the app handles the missing value: a new set starts at the match's usual target, and a started set does not end until someone sets its target. On 2026-12-23 production held one match without target scores, in progress with two rallies. The test database keeps 23 sets without one.

## TypeScript dual toolchain

`typescript` 6.x supplies the JS Compiler API for `typescript-eslint` via `eslint-config-next` and `ts-node` loading `jest.config.ts`. TS 7 lacks `lib/typescript.js`, so these tools stay on TS 6 until they support TS 7's new API. `next build` uses the TypeScript CLI from the `typescript` package, so a deploy still checks types with TS 6.

`tsgo`, the npm alias for Go-native `typescript@7`, is the type-check gate. `pnpm typecheck` runs it locally, in `pnpm verify` and in CI.

Keep the explicit `node node_modules/tsgo/bin/tsc` invocation in `typecheck`. The alias and TS 6 both install a `tsc` bin, so bare `tsc` and `pnpm exec tsc` are ambiguous, and no `tsgo` CLI is installed. Scripts, CI and docs use `pnpm typecheck`.

## Mock drift

When upgrading a mocked dependency, compare its real API with all affected setup and inline mocks. Check removed methods, changed signatures and new required fields. Fix the mocks and run the owning layer's boundary tests before merging.

After a Node upgrade, reassess the [Jest lane retry](./testing-strategy.md#where-tests-run) for Node 24.15's intermittent V8 `SIGSEGV` and remove it once the crash no longer reproduces.

## Type boundary drift

For domain type updates, change entities in `src/entities/` first (IDs, enums, names and optionality), then update `*ResponseSchema` in `src/lib/features/*/types.ts` to match controller output. Keep `*View` types inferred with `z.infer` and use them in presentation and boundary tests. Remove unnecessary casts and keep entity imports in `src/components/` and `src/lib/features/` limited to enum values.

Run `pnpm test`, `pnpm lint`, `pnpm typecheck` and `pnpm build`. Review requires corresponding schema and view updates when entity fields or names change, or an explicit PR note explaining why the boundary needs no update.
