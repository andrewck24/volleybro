# Skill adapters

Most skills in `.agents/skills/` are vendored and written for any repository; an adapter in this directory says how VolleyBro applies one. A skill without a row has no adapter. `pnpm check:workflow` fails when a row names a missing file or a skill that is not installed.

| Skill                           | Adapters                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `ask-matt`                      | `docs/agents/domain.md`, `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`                             |
| `code-review`                   | `docs/agents/issue-tracker.md`, `docs/agents/blueprint.md`, `docs/agents/test-audit.md`                             |
| `codebase-design`               | `docs/agents/domain.md`                                                                                             |
| `diagnosing-bugs`               | `docs/agents/domain.md`, `docs/agents/test-audit.md`                                                                |
| `domain-modeling`               | `docs/agents/domain.md`                                                                                             |
| `grill-with-docs`               | `docs/agents/domain.md`                                                                                             |
| `handoff`                       | `docs/agents/domain.md`                                                                                             |
| `implement`                     | `docs/agents/issue-tracker.md`, `docs/agents/blueprint.md`                                                          |
| `implement-spec`                | `docs/agents/issue-tracker.md`                                                                                      |
| `improve-codebase-architecture` | `docs/agents/domain.md`                                                                                             |
| `pr`                            | `WORKFLOW.md`, `docs/agents/domain.md`, `docs/agents/blueprint.md`                                                  |
| `pre-pr-review`                 | `docs/agents/issue-tracker.md`, `docs/agents/blueprint.md`, `docs/agents/test-audit.md`                             |
| `research`                      | `docs/agents/issue-tracker.md`                                                                                      |
| `setup-matt-pocock-skills`      | `docs/agents/domain.md`, `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`                             |
| `tdd`                           | `docs/agents/domain.md`, `docs/agents/test-audit.md`                                                                |
| `teach`                         | `docs/agents/domain.md`                                                                                             |
| `test-audit`                    | `docs/agents/test-audit.md`                                                                                         |
| `to-questionnaire`              | `docs/agents/issue-tracker.md`                                                                                      |
| `to-spec`                       | `docs/agents/domain.md`, `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`, `docs/agents/blueprint.md` |
| `to-tickets`                    | `docs/agents/domain.md`, `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`                             |
| `triage`                        | `docs/agents/domain.md`, `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`                             |
| `wait-what`                     | `docs/agents/domain.md`                                                                                             |
| `wayfinder`                     | `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`                                                      |

Specs and slices follow `to-spec` and `to-tickets` with the overrides in [Spec and slices](issue-tracker.md#spec-and-slices). Review at the Pre-PR gate always runs as `pre-pr-review`, also where `implement` or `implement-spec` names `code-review`.

When `WORKFLOW.md` names a skill only the developer can invoke, the agent reads its `SKILL.md` and follows it. `retro` waits for the developer.
