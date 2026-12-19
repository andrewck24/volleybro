# Triage labels

This file defines issue creation labels and maps the triage playbook’s state roles to GitHub (ADR-0069).

## Category roles

Apply exactly one category when creating an issue.

| Label           | Use                                                                  |
| --------------- | -------------------------------------------------------------------- |
| `bug`           | Current behavior is wrong.                                           |
| `documentation` | The deliverable is only docs or written decisions or guidance.       |
| `enhancement`   | All other work, including features, refactors, tooling and research. |

When creating an issue, add `needs-triage` if the developer has yet to confirm the work. Omit it for confirmed work. The developer decides on `ready-for-agent`; an agent adds it only on the developer's explicit consent, including when re-arming an issue.

## State roles

| Role              | Carrier      | Value             |
| ----------------- | ------------ | ----------------- |
| `needs-triage`    | label        | `needs-triage`    |
| `needs-info`      | label        | `needs-info`      |
| `ready-for-agent` | label        | `ready-for-agent` |
| `ready-for-human` | label        | `ready-for-human` |
| `wontfix`         | close reason | not planned       |

A duplicate is not `wontfix`: it is closed as a duplicate of the issue it repeats. A blocked issue carries a native blocked-by relation, not a label or status of its own.

The playbook gives `ready-for-human` to work that cannot be delegated — judgement calls, external access, design decisions, manual testing. Waiting at G1 or G2, and a run stopped for the developer, are that kind of work, so they carry the same label; which one it is follows from the status (ADR-0070). The status each label sits in, and who moves it, is the table in `WORKFLOW.md`.

## Runtime configuration

Arming puts an issue in Todo, but Symphony dispatches any issue that carries `ready-for-agent` in an active status. `active_states` must therefore list both Todo and In progress: without In progress, reconciliation stops a run the moment Symphony claims it, and a stopped run that is re-armed cannot resume (ADR-0070). Because `required_labels` also governs continuing a run, `ready-for-agent` on an In progress issue means an unattended run holds it, not a triage verdict. The labels themselves are created and renamed on the GitHub repository by hand, outside this repository's files.
