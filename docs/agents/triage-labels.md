# Triage labels

This file defines issue creation labels and maps the triage playbook’s state roles to GitHub (ADR-0069).

## Category roles

Apply exactly one category when creating an issue.

| Label           | Use                                                                  |
| --------------- | -------------------------------------------------------------------- |
| `bug`           | Current behavior is wrong.                                           |
| `documentation` | The deliverable is only docs or written decisions or guidance.       |
| `enhancement`   | All other work, including features, refactors, tooling and research. |

When creating an issue, add `needs-triage` if the developer has yet to confirm the work. Omit it for confirmed work.

## State roles

| Role              | Carrier      | Value             |
| ----------------- | ------------ | ----------------- |
| `needs-triage`    | label        | `needs-triage`    |
| `needs-info`      | label        | `needs-info`      |
| `ready-for-agent` | label        | `ready-for-agent` |
| `ready-for-human` | label        | `ready-for-human` |
| `wontfix`         | close reason | not planned       |

A duplicate is not `wontfix`: it is closed as a duplicate of the issue it repeats. A blocked issue carries a native blocked-by relation, not a label or status of its own.

`ready-for-human` covers judgement calls, external access, design decisions, manual testing and accepting a pull request; `WORKFLOW.md` (Status and labels) says when each label is set.

The labels themselves are created and renamed on the GitHub repository by hand, outside this repository's files.
