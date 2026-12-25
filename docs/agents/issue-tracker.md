# Issue tracker adapter

GitHub issues in `andrewck24/volleybro` hold intake, specs and progress. `WORKFLOW.md` owns the lifecycle and consent.

## GitHub issues and the Atelier Dev project

- Dependencies use native relations: a blocked issue is marked blocked by its blocker, and `wayfinder` tickets are sub-issues of their map. Write no dependency as label or prose alone.
- Milestones group themed work. Every issue is added to the Atelier Dev project (`gh project item-add 1 --owner andrewck24 --url <issue-url>`), which holds the fields:

| Field     | Values                                      |
| --------- | ------------------------------------------- |
| Status    | Backlog, Todo, In progress, In review, Done |
| Track     | the product track the work advances         |
| Priority  | P0 (highest) to P3                          |
| Estimate  | points, set as Estimation below states      |
| Iteration | the cycle the work is planned in            |

- Reference an issue as `#<N>`, or `<owner>/<repo>#<N>` across repositories. Commit trailers follow `WORKFLOW.md` (Branch and commit strategy); a pull request closes its issue with `Closes #<N>`.
- Linear is read-only history and takes no new work. The repository autolink resolves an old `ATE-<num>` reference to its Linear record.

## Triage labels

These are the issue creation labels and the GitHub mapping of the triage playbook's state roles.

### Category roles

Apply exactly one category when creating an issue.

| Label           | Use                                                                  |
| --------------- | -------------------------------------------------------------------- |
| `bug`           | Current behavior is wrong.                                           |
| `documentation` | The deliverable is only docs or written decisions or guidance.       |
| `enhancement`   | All other work, including features, refactors, tooling and research. |

When creating an issue, add `needs-triage` if the developer has yet to confirm the work. Omit it for confirmed work.

### State roles

| Role              | Carrier      | Value             |
| ----------------- | ------------ | ----------------- |
| `needs-triage`    | label        | `needs-triage`    |
| `needs-info`      | label        | `needs-info`      |
| `ready-for-agent` | label        | `ready-for-agent` |
| `ready-for-human` | label        | `ready-for-human` |
| `wontfix`         | close reason | not planned       |

A duplicate is not `wontfix`: it is closed as a duplicate of the issue it repeats.

`ready-for-human` covers judgement calls, external access, design decisions, manual testing and accepting a pull request.

## Issue format

An issue has two stages, both written in its description.

**Report**, at intake:

| Type                   | Sections                                                                                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bug                    | `Problem`, `Steps to reproduce`, `Expected`, `Actual`, `Environment` (only when it matters), `Cause` (optional; say whether it is confirmed or suspected) |
| Feature and other work | `Problem` (why it is needed), `Proposal` (what is wanted), `Alternatives` (optional)                                                                      |

A flaky test is a bug: name the test and when it started failing.

**Agreed work**, after G1: keep the report sections. Work that fits one session adds these four, in this order; the developer reads the first two:

1. `Testing decisions`: the seams to test at, or how the work is verified when it needs no test
2. `Out of scope`: what was discussed and refused
3. `Decisions`
4. `Acceptance criteria`

Work that needs several sessions follows [Spec and slices](#spec-and-slices). Acceptance criteria are not part of a report and are always headed `Acceptance criteria`. When the work is already agreed as the issue is created, write both stages at once.

Issues are mainly in English and end with `摘要`; a report the developer files by hand may be in Chinese, without `摘要`. Titles carry no `[Bug]` or `[Feature]` prefix: the label gives the category.

## Research and working notes

Keep research findings on the requesting issue, with dates, source links, what each supports, evidence gaps and relevant dissent. Research is not an accepted specification. Working measurements and plans stay on the issue too; only adopted knowledge needed to understand the delivered capability enters repository authorities.

## Spec and slices

The issue description is the spec; keep no parallel document. Cite the sources consulted, what each supports and the strongest one that disagrees. Attach a Claude artifact when diagrams, variants or images help. Record the G2 acceptance and the pull request on the issue.

When the work needs several sessions, the agent, after G1, reads and follows `.agents/skills/to-spec/SKILL.md`, then `.agents/skills/to-tickets/SKILL.md`, with these overrides. No separate command from the developer is needed.

- Write into the existing issue, never a new one or sub-issues. Keep what is already there.
- Skip their questions to the developer: the test seams and scope were settled at G1.
- Ignore their instruction to add `ready-for-agent`; `WORKFLOW.md` (Status and labels) decides labels.
- Set the final estimate, then run the pre-implementation review.

`implement-spec` may be used for the slices; `WORKFLOW.md` still decides worktrees, delegation, the pull request and cleanup.

### Slice checklist

The checklist in the execution issue description is the single source of slice status. One item per slice:

```markdown
- [ ] **S01 — <title>** · pending
  - Capabilities: `team-management/membership`
  - Outcome: <the narrow complete behavior>
  - Acceptance: <criteria that prove it>
  - Verification: <commands or checks>
  - Depends on: none
```

- IDs are stable (`S01`, `S02`, ...) and never reused or renumbered; merging, splitting or reordering slices keeps the IDs of untouched ones.
- A dependency is text, `Depends on: S01, S02` or `none`.
- Status is `pending` or `completed`. Switch an item to `completed` and tick its box only after its code merges. Runtime state such as claimed, executor or retries is never written into the checklist.
- A slice commit carries `Implements: S0X`.

## Estimation

Estimate in points, set in two steps:

| Step            | When                                                  | Value                                                                                                                                                                     |
| --------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Provisional** | Intake, without exploring code                        | One session 1. Several sessions: small (one layer, rule settled) 3, medium (cross-layer or one new decision) 5, large (near the slice limit) 8. Each `wayfinder` ticket 1 |
| **Final**       | Once the slices are written, or at G1 for one session | Slice count plus 1, at most 8. One session 1, or 2 when it had a pre-implementation review. Not changed afterwards                                                        |

- Estimate again when work outgrows one session.
- A slice that turns out larger than expected does not change the final value; the gap stays in the issue's timeline for calibration.
- After two Iterations, compare provisional and final values and adjust the tiers if they drift.

When planning an Iteration, count only the remaining point of an issue whose slices landed in an earlier Iteration; its Estimate stays unchanged.

## Per-Iteration maintenance

Each Iteration has one maintenance issue. Follow [Iteration maintenance](../maintenance-policy.md#iteration-maintenance) for VolleyBro's checklist.

## Grill decisions

When a grilling session settles a decision, record it on the issue immediately, one decision at a time, rather than batching them at the end. Create dependency links only from relationships the discussion established; never invent one.
