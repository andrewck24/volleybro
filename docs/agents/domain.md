# Domain documentation adapter

Before any Matt Pocock playbook explores or changes domain language, read root `GLOSSARY.md` and the decision records relevant to the affected capabilities. VolleyBro uses one domain context; `domain-modeling` owns glossary format and inline term resolution. Use `domain-modeling` to decide when a trade-off warrants an ADR; the repository stores it at the path below rather than the playbook's default `docs/adr/`, and the naming and numbering below replace the playbook's.

A decision record covers App behaviour or App architecture only. A decision about delivery, testing or Blueprint goes in the document that owns the rule: `WORKFLOW.md` or the contract file it links for that area, such as `docs/testing-strategy.md` or `docs/release-contract.md`.

A decision record belongs to the repository and lives in the flat store at `blueprint/content/decisions/`. Write it as `APP-xxxx-<slug>.json`, with the same `APP-xxxx` in `id` and in prose citations. A new record takes the highest number plus one, in four zero-padded digits. Gaps are normal and records are not renumbered.

Read an old `ADR-xxxx` record in [the decision store as it was](https://github.com/andrewck24/volleybro/tree/c43bc2158abfd68c394b187383b629c0ff6c5847/blueprint/content/decisions). Commit messages use the old numbers, and the [mapping](../migrations/adr-renumbering/mapping.md) gives the App record each old App number became; that store also holds the records removed since.

Write a decision record the moment the decision is made, and it is adopted from that moment. There is no proposed stage and no status field, because a decision that is still open is not written down as a decision. Record its title, decision body, alternatives, consequences, and revisit triggers, plus a non-empty `capabilities` array: each entry is the narrowest hierarchical capability or sub-capability ID affected by the decision, such as `game-recording/rally-input`; use a parent only for a decision that governs multiple children. Feature pages render the records whose `capabilities` name that page, matched exactly. Fill `originChange` with the branch slug of the work that made the decision, which leads a later reader to its pull request; leave it empty when there is none. The issue may summarize capability impact. The repository is the decision-record authority.

The schema in `blueprint/src/lib/decision-record.ts` is the sole executable definition, version 2; unknown keys fail validation. `originChange` records provenance, while `supersededBy` links a record to the decision ID that replaces it. Blueprint rendering never creates a second editable decision source.

Set `supersededBy` when a later decision replaces a record. A record's path stays fixed.

A record that exists on the merge-base is not rewritten or deleted: `pnpm check:workflow` (`checkDecisionImmutability`) allows an update to `supersededBy` in ordinary work. Correct a record by writing its successor and setting `supersededBy`. An edit the developer approved carries a `Decision-Amend: <id>` trailer, for example `Decision-Amend: APP-0001`, on a commit of the branch; the approval itself follows `WORKFLOW.md`, and the trailer exempts that one record only.

Before changing domain language or a decision, read the affected Feature pages, work in flight, code, and tests. Surface contradictions rather than silently rewriting an authority.

Before judging a conflict with in-flight design, read its spec and adopted decisions. Compare scope, readers/writers and conflict behavior on both sides; identify the unit each rule governs before declaring a contradiction.
