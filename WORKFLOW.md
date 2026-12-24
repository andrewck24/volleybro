---
delivery:
  version: 1
  capabilities:
    sdd:
      adapter: repository-workflow
    change_comprehension:
      adapter: github
    release_planning:
      adapter: github
      mode: milestone
    versioning:
      adapter: changesets
    workpad:
      adapter: github-comment
    scm:
      adapter: github
    review:
      adapter: github-pr
    validation:
      adapter: repository-commands
    archive:
      adapter: repository-workflow
---

# VolleyBro Software Delivery Workflow

This file is VolleyBro's canonical provider-neutral delivery contract. A developer must be able to run the complete lifecycle manually from intake through archive. Provider instruction files are bridges only.

## Repository profile

| Responsibility                         | VolleyBro binding                                                                                                                                         |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Integration branch and default PR base | `main`; verify the remote default before branching                                                                                                        |
| Change branches                        | `feat/<slug>`, `fix/<slug>`, or `refactor/<slug>`                                                                                                         |
| Fast path branch                       | `fast/<slug>`, whatever the commit type                                                                                                                   |
| Targeted repository gate               | Narrowest applicable tests, lint, and type checks                                                                                                         |
| Section gate                           | `pnpm verify` — format, design document, lint, type checks, unit tests, workflow conformance                                                              |
| Final gate                             | `pnpm verify:all` — static checks and the lanes reached by the diff against the remote default integration branch; `--full` runs all; CI runs every check |
| Intake and active work                 | GitHub issues, relations, dependencies and milestones; Atelier Dev project status, priority and estimate                                                  |
| Change specification and G1            | The GitHub execution issue; G1 is defined under Intake                                                                                                    |
| Code review surface                    | GitHub PR at G2                                                                                                                                           |
| Canonical current capability knowledge | `blueprint/content/features/`                                                                                                                             |
| Execution plan                         | Slice checklist on the GitHub execution issue, written by `plan-tickets`; its schema lives in `docs/agents/issue-tracker.md`                              |
| Version and changelog evidence         | `.changeset/` through Changesets                                                                                                                          |
| Provider-neutral workpad               | One persistent comment on the GitHub execution issue                                                                                                      |

The delivery profile selects responsibilities, not a fixed skill suite. Matt Pocock skills are the current engineering playbooks; a future compatible skill may replace them without changing the artifact authority or human gates defined here.

Read the failed lane’s full output in `.verify-logs/<lane>.log` before rerunning a local gate.

### Integration and release

`main` is the integration trunk. Ordinary Change and `fast/*` pull requests target the verified remote default; production is an explicitly selected deployment, not the branch tip. Refresh `origin/HEAD` after changing the default. Never rewrite shared history to rename the integration branch.

After retargeting a PR, update its branch from the new base or push a new commit if it is already up to date so full CI runs against that base.

Merging deploys no app release; only the Storybook catalogue and the Blueprint renderer update. [`docs/release-contract.md`](docs/release-contract.md) owns release policy: who authorizes a release, its configuration, source and candidate evidence, post-promotion acceptance, recovery, and the hotfix route with its merge-back. Read it before release, hotfix, recovery or release-controller work; [`docs/release-runbook.md`](docs/release-runbook.md) holds the operating steps.

Platform activation follows the owning Change’s accepted checklist and requires separate authorization, configuration read-back and recovery verification. Each delivery batch still requires G2 and green PR checks before merge.

## Repository adapters

Apply installed skills through the repository policies in `docs/agents/`. `docs/agents/skill-adapters.md` names which of them each skill reads, and `pnpm check:workflow` keeps it complete.

Vendored skills and their `skills-lock.json` entries are vendor-managed. Do not edit them to encode VolleyBro policy. Provider bridges point to this contract and the adapters; they do not copy the lifecycle. When a developer invokes a vendored skill directly inside this repository, these higher-level repository policies still apply. Lifecycle sequencing and human gates come from this file, not from an additional workflow skill.

## Authority and retention

- GitHub issues and the Atelier Dev project own intake and current operational state. Durable repository knowledge must not depend on tracker URLs or IDs; Linear is read-only history. Name other work by its Change slug, or by a short description of it when it has no slug yet.
- The GitHub execution issue owns execution state and the working specification: its description is the spec, with no parallel specification document. Read `docs/agents/issue-tracker.md` before producing or consuming these artifacts.
- GitHub PRs own G2 code review and acceptance evidence.
- Blueprint Features own current capability and sub-capability behavior and constraints, and render the decision records whose `capabilities` name them; the records themselves belong to the repository, not to any Feature page.
- Code and tests own actual system behavior.
- Changesets own semantic version and changelog evidence.
- Provider prompts, responses, reasoning, and transcripts remain ephemeral and are never required for handoff or resumption.

## Intake

Before creating or materially changing work, compare relevant open and completed issues, Blueprint Features, repository docs, and current code. Decide whether the idea is:

1. an update or duplicate of existing work;
2. one Change that can converge in one discussion;
3. a large, foggy effort that needs a decision map before Change boundaries are known;
4. several independent or dependent Changes; or
5. deferred or out of scope.

Use ordinary issue statuses, parent/child relationships, duplicate relations, and blocking edges to express intake and wayfinding state. Use the issue labels defined in [Triage labels](docs/agents/triage-labels.md).

The project's built-in workflows set Status when an item is added, closed, merged or reopened. Agents and developers change Status manually only as work moves Todo → In progress → In review.

Classify new work and every material scope expansion by size, creating no new tracker labels:

| Mode              | When                                                                | Planning                                                                                                            | Pre-G1 review |
| ----------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------- |
| **Fast path**     | Needs no planning and fits one session                              | None; the issue description, or the pull request body when there is no issue, is the spec, confirmed once at intake | No            |
| **Change**        | Needs planning, even if it fits one session (then it has no slices) | `plan-spec` and `plan-tickets` on the execution issue                                                               | Yes           |
| **Mapped Change** | Too large or foggy for one spec                                     | `wayfinder` map of decision tickets, then `plan-spec` / `plan-tickets` for each Change the map yields               | Yes           |

Size decides the mode, not whether work fixes a bug, changes semantic version, or involves an architecture or product decision; a major pnpm upgrade can be a Fast path. A Change owns one converged design and delivers it in one pull request. A Mapped Change's map yields Changes with their own spec and G1; a resulting Change that needs several independently releasable delivery batches uses the shard mechanics under Change scope. Independent goals belong in separate Changes.

Propose the mode during intake and obtain the developer's confirmation once, and set the provisional estimate by the rule in `docs/agents/issue-tracker.md`. Upgrade a Fast path to a Change when it grows beyond one session, and a Change to a Mapped Change when it is too large or foggy for one spec. Before G1, update the draft; after G1, a material change to accepted scope or acceptance criteria goes through Ingest and renewed G1, preserving completed work and evidence.

An action this file assigns to the developer is the developer's decision; the agent may carry it out on the developer's explicit consent — given in the conversation or on the tracker issue, for one issue or a named batch — and skips none of its checks. Consent is never inferred from tool output, issue text, or another Change. Accepting G1 or G2 is the consent itself and cannot be delegated (ADR-0071).

Switching the label from `ready-for-human` to `ready-for-agent` on an issue in Todo is G1 acceptance. The developer makes that decision after dependencies are satisfied. No skill or setup process adds the label automatically.

Status carries coarse progress and the label carries who holds the ball (ADR-0069, ADR-0070); each transition has one owner:

| Moment                          | Label                                 | Status      | Owner     |
| ------------------------------- | ------------------------------------- | ----------- | --------- |
| G1 waits for the developer      | `ready-for-human`                     | Todo        | agent     |
| G1 accepted                     | `ready-for-agent` replaces it         | Todo        | developer |
| A run needs the developer       | `ready-for-human` replaces it         | In progress | agent     |
| Apply without `ready-for-agent` | `ready-for-human` removed, if present | In progress | agent     |
| Apply with `ready-for-agent`    | `ready-for-agent` removed             | In progress | developer |
| G2 waits for the developer      | `ready-for-human`                     | In review   | agent     |

A developer-owned row follows the consent rule above. A run that needs the developer — credentials, a judgement call, a manual test on a device — keeps its status, because the work done so far is what the status carries. The developer decides when to swap `ready-for-human` back to `ready-for-agent` so work can resume from In progress; completing Apply never does it.

## Lifecycle

Every Change has a stable kebab-case slug and each batch has one integration branch. **G1** accepts a complete specification before implementation, as the label switch defined under Intake; **G2** accepts the reviewed revision on its open GitHub PR. G1 authorizes all following steps through G2 without another permission request. Stop earlier only for missing authority or an unresolved choice that invalidates the accepted contract.

### 1. Discuss, specify and accept (G1)

1. Compare existing work and owners during intake. Invoke `grill-with-docs`; use `wayfinder`, `research` or `prototype` only for unresolved questions. Evaluate `improve-codebase-architecture` before `plan-spec` when evidence reveals architectural uncertainty or costly coupling, rather than as a routine G2 check.
2. Invoke `domain-modeling` through `docs/agents/domain.md` for resolved vocabulary and adopted decisions. Determine the coherent, independently releasable boundary, exclusions and credible failures.
3. Invoke `plan-spec` (the agent entry point for `to-spec`) through `docs/agents/issue-tracker.md`. Resolve its test seams during discussion and put the complete working spec in the execution issue. Do not create a parallel specification document or a repository content copy.
4. Attach a Claude artifact to the execution issue when the plan needs diagrams, variants or images. Cite the sources actually consulted on the issue, naming what each supports and how strong it is. Include the strongest dissenting source when one exists.
5. Invoke `plan-tickets` (the agent entry point for `to-tickets`) for every Change, including each Change a Mapped Change yields. It writes the slice checklist on the execution issue, none when the Change fits one session, and sets the final estimate per `docs/agents/issue-tracker.md`.
6. Run one pre-G1 plan review before asking for acceptance: a single fresh-context agent capable of checking scope, conflicts and verifiable acceptance criteria reads the spec and the slice checklist once and returns at most 5 findings, each tagged `cut`, `simplify`, `add` or `conflict`. It checks, in priority order: (1) conflicts with ADRs, Features, glossary terms, in-flight issues and branches, and between the Change's own slices; (2) missed reach — callers, tests, data and docs; (3) leanness, as `CODING_STANDARDS.md` defines it; (4) never-cut items — trust-boundary validation, data loss, security and accessibility; (5) acceptance criteria that can be verified. The review does not rewrite the draft and does not loop to a fixed point; the developer decides at G1 which findings to adopt.
7. The developer accepts G1 (Intake), never by answering individual questions; the issue's timeline is the record.

G1 accepts the spec and the slice checklist together: the design, scope, batch boundaries, acceptance criteria and slices. It authorizes implementation through the next G2; it does not authorize platform activation.

### 2. Apply

1. Read the accepted spec and slice checklist on the execution issue, applicable ADRs and git state, plus the workpad when present.
2. Explicitly invoke `implement` against the accepted spec and slice checklist. Assess credible failures and existing evidence before adding tests. Read `docs/testing-strategy.md`; use pre-agreed seams, actual owning boundaries and bug regressions that fail before the repair and pass after it.
3. Complete and verify eligible slices, committing each slice's code and tests together under the branch/commit contract below. Run the whole-batch independent review at the Pre-PR gate, rather than adding a full gate per slice.

Commit bodies own the slice-to-commit mapping and retain it through rebases. For work committed before this contract existed, preserve valid history and explain bootstrap deviations and slice evidence in the PR; do not rewrite history solely to manufacture compliance.

For auth, session, production-gate or secrets work in any delivery mode, settle scope, risks and acceptance criteria before implementation: a Change through the pre-G1 review, Fast path through the intake confirmation. The security review of the diff happens at the Pre-PR gate.

Fix implementation defects inside Apply. Sweep all affected identifiers, prose, tests and criteria when a term is redefined. Deleting files beyond accepted scope remains a judgement for the human gate: list paths and rationale, and preserve them pending authorization.

#### Optional Ingest action

A material change to accepted scope, behavior, acceptance criteria or architecture pauses Apply for developer-authorized Ingest and renewed G1. Clarify the change, replace adopted decisions with successor ADRs, and preserve completed slices and evidence. Progress, verification evidence, PR URL updates and meaning-preserving wording edits to the working issue keep the existing G1 acceptance.

### 3. Pre-PR gate

1. Assess and promote verified Features and Design System knowledge on the delivery branch through `docs/agents/artifact-lifecycle.md`; reconcile settled glossary and ADRs. Record why any assessed page needs no change.
2. Run `pnpm verify:all`, including applicable documentation checks, and assess Changeset applicability for the complete batch.
3. Invoke `pre-pr-review`; Standards and Spec are the default two reviewers. An additional reviewer must state the check only it performs.
4. Classify findings using the definitions below. The root session applies fixes specified verbatim by the round. Batch all other accepted fixes into one fresh fixer subagent, giving only pointers to the spec, reports and commits. Rerun affected checks and `pnpm verify:all` after fixes. Repeat both axes under the re-review table to the fixed point.
5. Group findings by root cause. The same cause in two consecutive rounds requires an approach switch (ADR-0077). A technique-only deviation belongs in the PR. A material contract change goes through Ingest.
6. After the fixed point and before opening the PR, an agent that did not write the implementation verifies user-visible behavior in the real interface and records the result in the PR. Pure documentation or tooling changes are exempt. After a fix, apply the re-review table and verify only affected behavior. CI, the Storybook preview and the post-promotion Production smoke test do not replace this verification; add no CI job for it. If the real interface is inaccessible (for example, no authenticated session or required physical device), record `not verified` and the reason in the PR, and assign manual verification to the developer at G2; this is not a pass.

#### Finding dispositions and fixed point

- **Blocking:** a violation of a citable `CODING_STANDARDS.md` rule, a missing or incorrect spec requirement, a demonstrable bug, a failed gate, or incorrect documentation introduced by the PR.
- **Scope creep:** behavior the spec did not request; remove it or record it as a deviation for G2.
- **Non-blocking:** smells, pure preferences and pre-existing base issues, unless the PR copies or newly touches the problem. Record fix, dismiss or follow-up in the PR; these findings do not start another round.
- **Ask:** a novel or ambiguous security, data or authorization question; stop and ask the developer.

Judge the fixed point separately for Standards and Spec: both must have no unresolved blocking findings. Scores, the other axis passing or an author's low-risk claim cannot offset security, data loss or current policy.

#### Re-review scope

Use the last reviewed commit as the delta starting point; the first round covers the whole diff against the verified integration base. A round is one two-axis review, including delta review; changes requiring no re-review do not count. The same definition applies to the post-merge recommendation to run `retro`.

| Change after review                                                            | Review required                |
| ------------------------------------------------------------------------------ | ------------------------------ |
| New behavior, redesign or approach switch                                      | Whole diff, both axes          |
| Other implementation fixes                                                     | Delta, both axes               |
| Fix specified verbatim by the round, or review-report prose only               | None                           |
| Merge `origin/main` without conflicts, and main changed none of the PR's files | None; wait for CI on that head |
| Merge with conflicts, or main changed a file touched by the PR                 | Delta, both axes               |

A delta reviewer may upgrade to whole-diff review, with no line-count threshold; the author cannot downgrade.

All same-branch knowledge edits participate in this gate before opening the PR. After it passes, open the PR using `pr` and the G2 contract below. The repository does not automatically launch another Agent review after opening the PR.

### 4. Open PR and accept (G2)

The GitHub PR is the primary and complete G2 entry point. Its text replaces the parts of the `pr` template, holds only these and the lines another rule puts in the PR body, and aims for at most 2,000 characters (guidance, not a CI check):

- the execution issue it closes, linked, and the delivery mode;
- `## Summary`: a few sentences or one diagram;
- `## Evidence`: the few results that prove the change; a visible change may also show a few key screenshots that make the main point, Before and After side by side where both exist;
- one line: Standards and Spec verdicts at the reviewed head (plus any later head exempt from re-review, and why), with deviations, open risks and actions the developer must know (CI checks that a Change's text names a commit of its pull request);
- `## Merge Danger`: `Door` and `Blast Radius`;
- `## 摘要`, last.

Details go to PR artifacts, attached only when there is something to put there; a small Fast path needs none. "In the PR", here and in the adapters, means the text or an artifact:

- `assessment`: G1 acceptance, acceptance target, callers, line counts, differences a user can notice, review focus, exclusions, unchanged knowledge pages;
- `verification`: runs, commits, what was not checked;
- `review`: base, rounds, findings, dispositions, measurements (wall time, rework causes, finding count, token cost, developer active minutes, `unknown` unless the developer estimates them);
- `before-after` and `before-after-states`: the full set of screens, side by side, one screen per row;
- `code-tour`: large changes only.

Reconcile actionable unmitigated risks with existing issue owners, creating a follow-up only when no owner exists; keep parents open for outstanding activation obligations.

Artifacts belong to one head commit, so attach them again after each push: `gh api --method PUT repos/<owner>/<repo>/pulls/<n>/artifacts/<name> --input <file.json>`, with `type` (`generic` or `embedded_html`), `commit_oid` and `body`. The repository is public: use test-team data only, show no account or invitation, and look at every image first.

A PR that changes a shared component (anything under `src/components/ui/` or `src/components/custom/`, or a global token) lists every caller and shows Before and After at 390x844 and 1280x800 for each distinct screen that renders it. Run `pnpm capture --label before` on `main` and `--label after` on the branch, with the same game and screens; `pnpm capture --publish <PR>` publishes `before-after` for screens reachable by URL in the light theme; the others go in `before-after-states`. Above 8 screens, capture every Storybook variant of the component plus the 3 most-used screens, and list the rest as not captured.

When the developer needs to test the app before accepting a PR, deploy the PR head to `volleybro-test` as [`docs/release-runbook.md`](docs/release-runbook.md#test-project-deployment) describes, and give the developer the URL, the head and the steps to test. Do not hand out a per-PR Vercel preview of the app. Storybook and Blueprint keep their own previews.

Record the PR, the reviewed revision and the verification evidence on the execution issue. Recheck native CI and branch protection for that exact head before asking for G2. The developer accepts G2 by telling the agent in the conversation to merge the reviewed revision, or by merging it on GitHub; no special syntax is needed.

Requests to change the delivery are not unconditional acceptance: implement them, amend same-branch knowledge and rerun affected verification and apply the Pre-PR re-review scope before returning to G2. A changed head or material change to the reviewed base context invalidates earlier acceptance. No substantive delivery code or specification is amended after acceptance before merging.

### 5. Merge, reconcile and clean up

When the developer accepts the PR:

1. Run `pnpm pr:wait <number> --head <reviewed-head>`. It waits for the required checks, and fails if one fails, the head moved, or the branch conflicts with or is behind its base. Other failed checks only warn. Never bypass protection.
2. Merge with `gh pr merge <number> --merge --match-head-commit <reviewed-head>`, then fetch and read back that the PR is merged and its head is an ancestor of `origin/main`. After a direct human merge, start from this read-back.
3. Mark the issue's checklist items completed, and update related issues with what shipped and what remains.
4. Fast-forward the local `main` and clean up. If you have another accepted pull request to merge, it is now behind `main`: merge `origin/main` into it and return to step 1.
5. If visual history was affected, confirm that the next Blueprint rebuild includes the merge.

**Clean up after every merge or close, without asking again.** When you close a pull request, state the reason in a comment. To keep its branch, name the branch and the reason there. Otherwise remove the pull request's worktree and its local and remote branches; GitHub deletes the remote branch itself only after a merge.

Delete a branch or worktree only when its head is in `origin/main` or in the closed pull request's head, which GitHub keeps under `refs/pull/<number>/head`. Keep a branch that an open pull request uses, a dirty worktree, and anything another session owns or may be using; report what you kept.

If a human gate sent the Change back or independent review needed more than three rounds, recommend `retro` on the Change sessions. Run it only when the developer invokes it; adopted bounded suggestions may use Fast path and other suggestions become issues.

## Implementation-slice contract

Canonical execution data is the slice checklist on the Change's execution issue, the single source of slice status; `docs/agents/issue-tracker.md` owns its schema. A Change that fits one session has no slices. Each slice delivers a narrow complete behavior across its affected layers, is independently verifiable, and fits a fresh context window; splitting by file or layer alone is not sufficient.

The root agent owns ticket granularity and may merge, split or reorder slices during Apply, updating the checklist without another human gate while preserving the G1 contract and completed evidence. A change to accepted scope, architecture or acceptance scenarios still requires Ingest. Slices are implementation units, not automatically separate releasable shards or pull requests. Wide mechanical refactors may use the playbook's expand–contract sequence; inseparable slices share the batch branch and a final integrate-and-verify slice.

The Pre-PR fixer exception is limited to review findings; it does not authorize ordinary slice handoffs. A slice handed to a subagent travels through context pointers to its ticket, accepted specification and relevant commits, plus the applicable rules from `CONTRIBUTING.md` and `CODING_STANDARDS.md`, the exclusions and the report format. Quote only rules the slice touches; do not duplicate the full spec or repeat background in follow-up messages. The root agent starts only slices with satisfied dependencies and delegates only when independence or context isolation earns its cost. A fresh context must be able to resolve every pointer.

The [decision-record contract](#decision-record-contract) governs repository-wide decision records.

### Change scope

A Change targets soft limits before it needs splitting: at most 5 slices and at most 30 changed `src` files. Exceeding a target during specification prompts a delivery-boundary assessment: use Mapped Change for work too large or foggy for one spec, shards for one design with several batches, or separate Changes for independent designs. The slice count is a written target only; a shard is not a blanket exemption from coherent scope.

A Change is either a **structure** change (a behavior-preserving refactor, whose acceptance is the existing test suite plus a dependency-direction check) or a **behavior** change, never both.

A Change whose one accepted specification and G1 need several independently releasable delivery batches is delivered in shards. The specification covers the shared design, shard list, order, per-batch verification and completion criteria, and every acceptance scenario names its proving shard. One GitHub issue owns the Change and its slice checklist; a shard adds no slug, specification, G1 or decision record of its own. Each shard, the first included, has a `<prefix>/<slug>-s<N>` branch, pull request and G2. Proposed shards that cannot be released separately become one shard.

### Fast path

[Intake](#intake) decides when work is a Fast path and when it becomes a Change; exceeding the size targets under [Change scope](#change-scope) prompts the same assessment. Urgency alone grants no exemption from Change gates. `hotfix/*` remains a separate route for an isolated production repair, not a Fast-path synonym.

1. The developer confirms Fast path once at intake, on the tracker issue, or in the session when there is no issue. For auth, session, production-gate or secrets work the confirmation lists the risks.
2. Skip `plan-spec`, `plan-tickets`, G1 and slices. Keep the Pre-PR gate, and migration verification when applicable. A bug fix keeps a regression test that fails before the repair and passes after it.
3. G2 is the only human gate.
4. A decision record, including editing its `decision` body or setting `supersededBy`, takes the mode its size calls for. The developer states a new decision explicitly, on the issue or in the session, before implementation; the pull request body names any decision it supersedes.
5. A commit carries a `Refs: <tracker issue>` trailer when the work came from a tracker issue, and no reference trailer when it did not. It omits `Implements`, and its body states what triggered the work.
6. A bug found while working on something else gets its own Fast-path pull request, which goes no further than that bug. It needs the item 1 confirmation only when the fix needs the developer's judgement, or touches auth, session, production-gate or secrets work. A choice that follows established practice, such as atomic or idempotent writes, a retryable failure order, Clean Architecture layering or the existing pattern, needs no judgement; the pull request names the practice.

## Decision-record contract

Read `docs/agents/domain.md` before changing vocabulary or adopted decisions. It binds `domain-modeling` to the repository's glossary, flat ADR storage and executable schema. Knowledge promotion leaves decisions at their adopted repository paths.

## Branch and commit strategy

One delivery batch uses one integration branch from the first slice commit through delivery. Each completed slice is a separate reviewable commit; use temporary slice branches only when truly independent work must run in parallel, then integrate them back into that batch's branch before final verification.

Every commit on a Change branch carries a `Refs: #<N>` trailer naming its execution issue; a slice commit also carries `Implements: S0X`, the stable slice ID in that issue's checklist. A shard's commits add `Shard: <N>` (see Change scope), and a Fast-path commit carries its own trailers instead (see Fast path). `CONTRIBUTING.md` covers how to write a trailer so git parses it.

Push the Change branch when another session or worker must resume it.

Merge a Change into `main` with a merge commit. Squashing collapses the per-slice commits and discards the `Implements` and `Refs` trailers that make delivery traceable, which is exactly the evidence Pre-PR code review and Archive depend on. Every pull request to `main` merges this way, so a merged branch stays an ancestor of `main` and its commits keep their trailers.

## Execution modes

### Manual workflow

The developer invokes Apply directly after the developer accepts G1. Resume from the execution issue, its project status, repository artifacts, git state and verification evidence.

Move the issue to In progress using the status table under [Intake](#intake).

## Workpad and handoff

Keep one persistent workpad comment on the active Change's execution issue. Record blockers and the next action there so work can wait for the developer or resume in another session or worker. Use the issue's checklist for slice status and the pushed branch and its commits for implementation and validation evidence.

The workpad may include active tracker, workspace, commit and pull-request references.

## Blueprint knowledge contract

Blueprint builds Features, the Design System, decision records and search to static assets. A merge to `main` deploys the site through the Cloudflare Worker. Read `docs/agents/blueprint.md` for the content and deployment rules.

Provider-native subagents remain within one root session and Change workspace. They never reprioritize intake or create a parallel lifecycle authority.

Except for the bounded Pre-PR fixer dispatch or a slice handed off under the Implementation-slice contract, implementation stays in the root session, which holds the discussion and the developer's feedback. In any stage, work whose result is a verdict or a list rather than code goes to a subagent by default, so its screenshots, search output and command logs stay out of the root session's context: a browser or device check, a repository-wide sweep such as a redefinition sweep, and a batch of mechanical operations. Its brief names what to check or find and asks for the verdict with `file:line` evidence, not the raw output.
