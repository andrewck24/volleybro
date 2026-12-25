# Triage labels

This file defines issue creation labels and maps the triage playbook’s state roles to GitHub.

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

A duplicate is not `wontfix`: it is closed as a duplicate of the issue it repeats.

`ready-for-human` covers judgement calls, external access, design decisions, manual testing and accepting a pull request.
