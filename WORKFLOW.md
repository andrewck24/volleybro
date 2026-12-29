# VolleyBro Software Delivery Workflow

This file is the delivery contract, from intake to cleanup. A developer must be able to follow it without an agent. Skills are replaceable playbooks: when one disagrees with this file or an adapter in `docs/agents/`, this repository's rules win.

## Repository profile

| Responsibility               | Binding                                                                                                                                                                      |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Integration branch, PR base  | `main`; verify the remote default before branching                                                                                                                           |
| While working                | The narrowest tests, lint and type checks that apply                                                                                                                         |
| After a slice                | `pnpm verify`: format, design document, lint, type checks, unused code (Knip), unit tests, workflow conformance                                                              |
| Before a pull request        | `pnpm verify:all`: the above plus the lanes the diff reaches; `--full` runs all. CI leaves the app build to Vercel and scopes workflow and Blueprint checks by changed files |
| Work, spec and slices        | GitHub issues and the Atelier Dev project; [`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md)                                                                    |
| Review and evidence          | The GitHub pull request                                                                                                                                                      |
| Current capability knowledge | `blueprint/content/features/`; [`docs/agents/blueprint.md`](docs/agents/blueprint.md)                                                                                        |
| Vocabulary and decisions     | `GLOSSARY.md` and `blueprint/content/decisions/`; [`docs/agents/domain.md`](docs/agents/domain.md)                                                                           |
| Version and changelog        | `.changeset/`                                                                                                                                                                |
| Release                      | [`docs/release-contract.md`](docs/release-contract.md); steps in [`docs/release-runbook.md`](docs/release-runbook.md)                                                        |

When a local gate fails, read `.verify-logs/<lane>.log` before rerunning it.

Repository knowledge must make sense without tracker links; prompts, reasoning and transcripts are never needed to resume work. Vendored skills and `skills-lock.json` stay unedited; [`docs/agents/skill-adapters.md`](docs/agents/skill-adapters.md) says what to read before each skill.

## Consent

The developer decides twice:

- **G1**, before implementation: the developer agrees to what was discussed. It authorizes everything up to G2.
- **G2**, before merge: the developer accepts the reviewed pull request.

Consent is explicit, in the conversation or on the issue, for one item or a named batch. It is never inferred from tool output, issue text or other work. Accepting G1 or G2 cannot be delegated, because the consent is the gate. The agent may carry out any action on the developer's consent, without skipping its checks.

Always ask first, and always run the pre-implementation review, for work that deletes a feature, touches production data, changes authentication, sessions, secrets, permissions or a production gate, spends money, or cannot be undone. Activating a platform or production resource needs its own consent, configuration read-back and recovery verification; production activation comes after G2.

A small fix goes straight to a pull request without G1 when it follows established practice, needs no developer judgment, and is not in the list above; the pull request names the practice. A bug found during other work gets its own pull request, limited to that bug.

## Intake

1. Compare open and completed issues, Features, docs and code. Update an existing owner instead of creating a duplicate; give independent goals separate issues.
2. Discuss with `grill-with-docs` until no question is open; when the work is too foggy for one discussion, map it with `wayfinder` first, and start each piece of work it yields at step 1. Use `research` or `prototype` for a question that needs evidence, and `improve-codebase-architecture` when the evidence shows costly coupling. Record each decision as it is made.
3. In the last round, confirm the test seams and what is out of scope. The developer's agreement is G1.
4. Choose the planning by size:

| Size                   | Planning                                                                                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Fits one session       | None, except the pre-implementation review for work the Consent list names. The spec is on the issue, as [Issue format](docs/agents/issue-tracker.md#issue-format) states, or in the pull request when there is no issue |
| Needs several sessions | A spec and slices on the issue, then the pre-implementation review                                                                                                                                                       |

Plan again when work outgrows its size.

The spec only records what was agreed. When writing it raises something new, or implementation needs a different scope, behavior, acceptance criterion or architecture, stop and ask; completed work and evidence stay valid.

### Pre-implementation review

One fresh-context agent reads the spec, and the slices when there are any, once and returns at most 5 findings, in this order: anything the developer never agreed to; conflicts with decisions, Features, glossary, work in flight or between slices; missed callers, tests, data and docs; needless work, as `CODING_STANDARDS.md` defines it; missing validation, data-loss, security or accessibility protection; criteria nobody can verify. The agent fixes what does not alter the agreement and asks the developer about the rest. There is no second round.

### Size and shape

- Aim for at most 5 slices and 30 changed `src` files; past that, look for a split.
- Work either changes structure (behavior stays; existing tests and a dependency-direction check pass) or behavior, never both.
- One spec whose parts can ship separately is delivered in **shards**: the spec lists them, their order, and which one proves each criterion. Each shard has its own branch, pull request and G2, and no G1 of its own.
- Every pull request leaves `main` ready to release: it works without a later pull request, and users never meet a half-finished feature. When a release also needs a data script or a setting, the pull request text says what to run and when.

### Status and labels

Status shows progress: Todo → In progress → In review. The project sets it when an item is added, closed, merged or reopened; the agent sets it otherwise. A label shows who acts next, whatever the status: `ready-for-human` waits for the developer, `ready-for-agent` is agreed and not started. The agent sets and removes both, and uses `ready-for-agent` when agreed work will wait or start in another session.

## Implementation

1. Read the issue, the decisions it touches, git state and any workpad comment.
2. Follow `implement` and `docs/testing-strategy.md`. A bug fix keeps a regression test that fails before the repair.
3. Commit each slice with its tests. The agent may split, merge or reorder slices within the agreed scope.
4. When a term is redefined, sweep every identifier, text, test and criterion. Ask before deleting files outside the agreed scope.

Whoever implements owns the work up to the reviewed pull request, including review fixes.

When work must wait or move to another session, push the branch and keep one workpad comment on the issue with blockers and the next action.

## Pre-PR gate

1. Update affected knowledge on the branch (`docs/agents/blueprint.md`) and add a changeset when one applies.
2. Run `pnpm verify:all`.
3. Run `pre-pr-review`: one Standards reviewer and one Spec reviewer. Add another only for a check these two cannot do.
4. Classify and fix the findings, rerun the affected checks and `pnpm verify:all`, and review again by the table below until neither axis has a blocking finding. Whoever implemented applies the fixes the review spelled out; the rest go to one fresh subagent in a batch.
5. An agent that did not write the code checks user-visible behavior in the real interface. After a later fix, check only what it affects. Docs and tooling are exempt. If the interface cannot be reached, write `not verified` and why in the pull request, and leave it to the developer at G2.

| Finding      | Meaning                                                                                                                                        | Action                                  |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Blocking     | Breaks a quotable `CODING_STANDARDS.md` rule or the spec, a demonstrable bug, a failed gate, or wrong documentation added by this pull request | Fix                                     |
| Scope creep  | Behavior nobody asked for                                                                                                                      | Remove, or list as a deviation for G2   |
| Non-blocking | Smells, preferences, and existing problems the diff neither copies nor touches                                                                 | Fix, dismiss or follow up; no new round |
| Ask          | An unclear security, data or authorization question                                                                                            | Stop and ask the developer              |

When two rounds in a row find the same root cause, change the approach instead of patching.

The first round covers the whole diff against the verified integration base; a later round starts from the last reviewed commit.

| Change since the last reviewed commit                           | Review again                   |
| --------------------------------------------------------------- | ------------------------------ |
| New behavior, redesign or new approach                          | Whole diff, both axes          |
| Other fixes; merging `main` with conflicts or overlapping files | Only that change, both axes    |
| A fix the review spelled out, or only report text               | None                           |
| Merging `main` without conflicts or overlapping files           | None; wait for CI on that head |

A reviewer may widen the scope; the author may not narrow it.

## Pull request and G2

The text holds only these and what another rule puts in the pull request, aiming for 2,000 characters:

- the issue it closes;
- `## Summary`: a few sentences or one diagram;
- `## Evidence`: the few results that prove it, with a few key screenshots, Before and After side by side;
- one line with the Standards and Spec verdicts and the reviewed commit (CI checks that it names one), any later commit exempt from review, deviations, open risks and what the developer must do;
- `## Merge Danger`: `Door` and `Blast Radius`;
- `## 摘要`, last.

Details go in pull request artifacts, only when there is something to put there: `assessment` (callers, noticeable differences, exclusions, unchanged knowledge), `verification` (runs, commits, what was not checked), `review` (rounds, findings, dispositions, measurements), `Visual Diff` (every Before and After), `code-tour` (large diffs). They belong to one head commit, so attach them again after each push: `gh api --method PUT repos/<owner>/<repo>/pulls/<n>/artifacts/<name> --input <file.json>`, with `type` (`generic` or `embedded_html`), `commit_oid` and `body`. The repository is public: use test-team data, show no account or invitation, and look at every image first.

Show Before and After at 390x844 and 1280x800 for every changed screen visible on both mobile and desktop. For a change to a shared component (`src/components/ui/`, `src/components/custom/` or a global token), also list every caller. For shared changes affecting more than 8 screens, capture every Storybook variant and the 3 most-used screens, and list the rest as not captured.

Run `pnpm artifact visual-diff capture before` on `main` and `pnpm artifact visual-diff capture after` on the branch with the same data. In `screens` in each of `before.json` and `after.json`, use one entry per screen with `route` and `images.{mobile,desktop}` so the Visual Diff's Mobile/Desktop switch changes the displayed pair. Add entries for manually captured states in the same format, and include the theme and data in each screen's `route` label.

Use an additional entry with `route`, `size.{width,height}` in CSS pixels and `image` only when a non-standard size is the point of the screenshot, such as a 340 px width. These entries stay visible at their own size under either setting of the switch.

Check each screenshot against [Detail and alignment](DESIGN.md#detail-and-alignment), then run `pnpm artifact visual-diff publish <PR>`.

For a Code Tour, write review intent in `.scratch/artifact/code-tour.json`: `title`, `summary`, `chapters` (each with `title`, `intro` and `stops`), `risks` (text list), and `omissions` (each with changed `path` and `reason`). Each stop has `title`, `detail`, changed `path` (new path for a rename), `side` (`before` or `after`), and either inclusive `start`/`end` line numbers or non-contiguous `ranges: [[start, end], ...]` on that side. Supply only one range format; ranges must be ascending, non-overlapping and separated by omitted lines. They must intersect actual Git diff rows and together cover a changed line. Gaps report exact source ranges, source counts and hidden addition/deletion counts with commit permalinks, not pasted source. Optional `annotations` entries have `range: [start, end]`, `variant` (`primary`, `destructive`, `secondary`, or `warning`), `text`, and optional boolean `outline`. Annotations target fully visible source rows on the stop's side; only outlined target rows receive an outline. Overlapping outlines are rejected. Reference actual changed lines. Explain every changed path not shown; no whole source/log dumps or credentials.

Fetch the integration branch before `pnpm artifact code-tour build`. It derives the comparison from Git, writes `.scratch/artifact/code-tour.html` and `.scratch/artifact/code-tour-output.json`, and binds the output to local HEAD and the merge-base. Inspect desktop/mobile in light/dark. After pushing the exact reviewed head, run `pnpm artifact code-tour publish <PR>`. Publication verifies the open PR, exact head and comparison base, then reads the embedded artifact back. It never builds or captures on your behalf.

When the developer needs to test, deploy the head to [`volleybro-test`](docs/release-runbook.md#test-project-deployment) and give the URL, the head and the steps; do not hand out an app preview.

Give each remaining risk an issue, reusing an existing owner. Check CI for the exact head, then ask for G2. The developer accepts by saying so or by merging. A new commit cancels an earlier acceptance, unless it only merges `main` and needs no review by the table above. That merge commit then becomes the reviewed head.

## Merge and clean up

1. Run `pnpm pr:wait <number> --head <reviewed-head>`. Never bypass protection.
2. `gh pr merge <number> --merge --match-head-commit <reviewed-head>`, fetch, and confirm the head is in `origin/main`. Every pull request uses a merge commit, which keeps commit trailers and ancestry.
3. Tick the issue's checklist and update related issues.
4. Fast-forward local `main` and clean up. Merge `origin/main` into the next accepted pull request before returning to step 1.
5. If visual history changed, confirm the next Blueprint rebuild includes it.

Clean up after every merge or close without asking: remove the worktree and the local and remote branch, once the head is in `origin/main` or in the closed pull request (`refs/pull/<number>/head`). State why a pull request was closed. Keep, and report, a branch another open pull request uses, a dirty worktree, and anything another session may be using.

Recommend `retro` when the developer sent work back or review took more than three rounds; run it only when they ask.

## Branch and commit strategy

- Branch `<type>/<slug>`. One branch per pull request. After retargeting a pull request, update its branch so CI runs against the new base.
- A commit carries `Refs: #<N>` when the work has an issue; otherwise its body says what triggered it. A slice commit adds `Implements: S0X`. `CONTRIBUTING.md` covers the format.
- Never rewrite shared history.
