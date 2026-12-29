---
name: pre-pr-review
description: "Run a Standards and Spec review round, or the test audit, at the Pre-PR gate. Use for every review round and for the test audit before a pull request; wraps the vendored code-review and test-audit with this repository's overrides."
---

# Pre-PR Review

Read the adapters named for this skill in `docs/agents/skill-adapters.md` before either part.

## Review round

Read `.agents/skills/code-review/SKILL.md` and follow it, with only these overrides. The vendored skill stays untouched and keeps following upstream.

1. Take the fixed point from the review-again table in `WORKFLOW.md` (Pre-PR gate).
2. The spec is the execution issue description. Without an issue, use the drafted pull request body.
3. The Standards brief names the leanness check in `CODING_STANDARDS.md`.
4. Every finding quotes the applicable rule or spec sentence and includes a code excerpt or failing output. Sub-agents only report and leave no changes.
5. The word limit excludes the multi-write and authorization evidence `CODING_STANDARDS.md` requires.
6. A later round gives each sub-agent every earlier report and disposition.
7. When the change has Before/After screenshots, the Spec brief opens each pair and reports every visible difference outside the diff's scope; each such difference blocks unless the drafted PR body explains it.
8. Next step: classify the findings under `WORKFLOW.md` (Pre-PR gate).

## Test audit

A step of its own, outside the review rounds. Start one reviewer with a fresh context window. Its brief tells it to read `.agents/skills/test-audit/SKILL.md`, that skill's `references/`, `docs/agents/test-audit.md` and the change, then:

1. List every rule the change adds or alters.
2. Find the test that owns each rule.
3. Prove a gap by breaking the program so the rule no longer holds and seeing the tests stay green.
4. Report the gaps, and the tests of little value.

The run ends at the report: the reviewer restores everything it broke and leaves no changes.
