# Issue tracker adapter

GitHub issues in `andrewck24/volleybro` own intake, execution status, dependencies and dispatch eligibility. `WORKFLOW.md` owns lifecycle and human gates. Repository knowledge remains understandable without tracker IDs or URLs.

## GitHub issues and the Atelier Dev project

- Dependencies use native relations: a blocked issue is marked blocked by its blocker, and a Mapped Change's decision tickets are sub-issues of its parent. Write no dependency as label or prose alone.
- Milestones group themed work. Every issue is added to the Atelier Dev project (`gh project item-add 1 --owner andrewck24 --url <issue-url>`), which holds the fields:

| Field     | Values                                              |
| --------- | --------------------------------------------------- |
| Status    | Backlog, Todo, In progress, In review, Done         |
| Track     | the product track the work advances                 |
| Priority  | P0 (highest) to P3                                  |
| Estimate  | points, set as Estimation and capacity below states |
| Iteration | the 1-week cycle the work is planned in             |

- Reference an issue as `#<N>`, or `<owner>/<repo>#<N>` across repositories. A commit names its issue in a `Refs: #<N>` trailer; a pull request closes it with `Closes #<N>`.
- Linear is read-only history and takes no new work. The repository autolink resolves an old `ATE-<num>` reference to its Linear record.

## Specification and G1

The GitHub execution issue description is the working spec; do not create a parallel specification document. A Fast path issue's description is its spec, confirmed once at intake. G1 is the developer switching the issue's label from `ready-for-human` to `ready-for-agent`; the issue's timeline is the record, and nothing is written to EmDash or the issue description for it. G1 acceptance authorizes implementation through G2; it does not authorize production resource setup or platform activation.

## Blueprint Change page

A Blueprint Change page is written only for (a) a major UI change, such as a design-system change, or (b) a flow change that needs a Pele interactive flowchart. It is an EmDash entry at the Change's stable kebab-case slug, written as Portable Text and versioned typed blocks directly through EmDash MCP, and reviewed through a signed private EmDash preview at the same Blueprint route before it is published. The entry's `linear_issue` field is optional. Publishing needs no tracker call. If page content changes after the developer accepted G1, create a new draft, preview it and renew G1; do not overwrite the accepted page.

GitHub is the source for status, merge dates and PR statistics; EmDash stores no manual copies. A page may publish with an empty `pull_requests` list; it appears as **進行中** without PR-derived metrics until its PR URLs are added. G2 evidence belongs to the GitHub PR. G2 reviews code only; it does not require a new EmDash publication. See `docs/agents/blueprint.md` for private preview and publication behavior.

## Tickets and execution

`plan-tickets` (wrapping `to-tickets`) writes the slice checklist on the execution issue according to `WORKFLOW.md`; slices are not sub-issues and carry no native blocking relations. The root performs granularity and dependency assessment. Fetch referenced issue bodies and comments when needed. Preserve completed evidence.

Ticket creation adds no dispatch label. `ready-for-agent` remains the developer's G1 switch. `implement-spec` draft-PR, concurrency and cleanup defaults defer to repository gates, delegation and worktree ownership. Explicitly invoke `implement` for Apply. Skill outputs keep their full relevant contents.

### Slice checklist

The checklist in the execution issue description is the single source of slice status. One item per slice:

```markdown
- [ ] **S01 — <title>** · pending
  - Capabilities: `platform/delivery-workflow`
  - Outcome: <the narrow complete behavior>
  - Acceptance: <criteria that prove it>
  - Verification: <commands or checks>
  - Depends on: none
```

- IDs are stable (`S01`, `S02`, ...) and never reused or renumbered; merging, splitting or reordering slices keeps the IDs of untouched ones.
- A dependency is text, `Depends on: S01, S02` or `none`.
- Status is `pending` or `completed`. Switch an item to `completed` and tick its box only after its code merges. Runtime state such as claimed, executor or retries is never written into the checklist.
- A slice commit carries `Implements: S0X`.

## Estimation and capacity

Estimate in points, set in two steps:

| Step            | When                                                                   | Value                                                                                                                                                                                                                                      |
| --------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Provisional** | Intake, from the classification only (no code exploration, no slicing) | Fast path 1. Change: small (one layer, rule settled) 3, medium (cross-layer or one new decision) 5, large (near the slice cap) 8. Mapped Change: each wayfinder decision ticket 1; the Changes it yields are estimated at their own intake |
| **Final**       | `plan-tickets`                                                         | Slice count plus 1, capped at 8; a one-session Change without slices is 2. Not changed afterwards                                                                                                                                          |

- Estimate again provisionally when a Fast path is upgraded to a Change.
- A slice that turns out larger than expected does not change the final value; the gap stays in the issue's timeline for calibration.
- After two Iterations, compare provisional and final values and adjust the tiers if they drift.

An Iteration holds 20 points (Linear cycles 2–4 averaged about 23; the figure is lowered for weekly dev-notes and articles); revisit it after a few more Iterations. A Change whose slices landed in an earlier Iteration counts only its remaining point.

## Per-Iteration maintenance

One standing issue, andrewck24/hq#19 (title prefix `[Cycle]`), reviews the repository, its dependency and security updates and the issues waiting on outside conditions, runs the Iteration retro, and turns what it finds into tracked work; it is not a lifecycle step in `WORKFLOW.md`. Its description is the single home of the routine's steps. It runs at the end of each Atelier Dev Iteration, and each run adds a comment on that issue with the Iteration's specifics; nothing schedules it automatically.

## Grill decisions

When a grilling session settles a decision, record it on the issue immediately, one decision at a time, rather than batching them at the end. Create dependency links only from relationships the discussion established; never invent one.
