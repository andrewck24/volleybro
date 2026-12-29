# Test audit adapter

The vendored `test-audit` skill comes from another repository and names that repository's files, commands and workflow. Read each of its references through this table; everything else in the skill applies as written.

| The skill says                                                               | In VolleyBro                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| boundary and cost guide (`docs/help/testing/writing-tests.md`)               | [`docs/testing-strategy.md`](../testing-strategy.md): its tier table decides the owner boundary, and its Test Value section is the authoring gate this skill serves.                                                                                                 |
| proof policy (`openclaw-testing`)                                            | Run the owner test and its siblings with the tier's runner: `pnpm test <path>` for a unit test, `pnpm test:integration <path>` for an `.itest.ts`, `pnpm test:workflow` for `scripts/`. The gates before the pull request are in `WORKFLOW.md`'s Repository profile. |
| active Vitest checkouts                                                      | Does not apply: each worktree runs its own tests.                                                                                                                                                                                                                    |
| `pnpm deadcode:dependencies`, `deadcode:unused-files`, `deadcode:exports`    | `pnpm knip`, which reports unused files, exports and dependencies in one run.                                                                                                                                                                                        |
| autoreview                                                                   | The `pre-pr-review` skill.                                                                                                                                                                                                                                           |
| commit, push or land through the native maintainer workflow                  | `WORKFLOW.md`: a pull request, merged only after G2.                                                                                                                                                                                                                 |
| a subsystem such as `extensions/telegram`, or one core area (campaign lanes) | One owner area of `src/`: a layer (`entities`, `applications`, `infrastructure`, `interface`) or one feature's slice across them. A shard that deletes or moves tests runs as a campaign, with the ledger `docs/testing-strategy.md` defines.                        |
| classify the changed gate with `node scripts/check-changed.mjs --dry-run`    | `pnpm verify:all --dry-run` prints which lanes the diff runs.                                                                                                                                                                                                        |
| CI routing, test inventories and shrink-only line-cap baselines              | Vitest projects in `vitest.config.ts` route tests by path, and VolleyBro keeps no test inventory or line-cap baseline; a moved test only needs the tier home `docs/testing-strategy.md` names.                                                                       |
| durable test-ownership rules in the subsystem's `AGENTS.md`                  | `docs/testing-strategy.md`, the one home for test rules.                                                                                                                                                                                                             |

## At the Pre-PR gate

The auditor reads this adapter, the skill and the change, then:

1. Lists every rule the change adds or alters.
2. Finds the test that owns each rule.
3. Proves a gap by breaking the program so the rule no longer holds and seeing the tests stay green.
4. Reports the gaps, and the tests of little value.

The run ends at the report: the auditor restores everything it broke and leaves no changes.
