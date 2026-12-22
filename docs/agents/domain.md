# Domain documentation adapter

Before any Matt Pocock playbook explores or changes domain language, read root `GLOSSARY.md` and the decision records relevant to the affected capabilities. VolleyBro uses one domain context; `domain-modeling` owns glossary format and inline term resolution. Use `domain-modeling` to decide when a trade-off warrants an ADR; the repository stores it at the path below rather than the playbook's default `docs/adr/`, and the naming and numbering below replace the playbook's.

New workflow and Blueprint rules go in `WORKFLOW.md` or in the contract file it links for that area. Release rules live in `docs/release-contract.md`.

A decision record belongs to the repository and lives in the flat store at `blueprint/content/decisions/`. New records cover App decisions. Write them as `APP-xxxx-<slug>.json`, with the same `APP-xxxx` in `id` and in prose citations. Add one to the highest App number, and use four zero-padded digits.

Delivery and Blueprint decisions form a closed archive. They keep their filenames and stored four-digit IDs, displayed and cited as `ADR-xxxx`. The original App numbers are indexed by the old-to-new mapping at `docs/migrations/adr-renumbering/mapping.md`.

Write a decision record the moment the decision is made — during a Change's Discuss, or outside any Change — and it is adopted from that moment. There is no proposed stage and no status field, because a decision that is still open is not written down as a decision. Record its title, decision body, alternatives, consequences, and revisit triggers, plus a non-empty `capabilities` array: each entry is the narrowest hierarchical capability or sub-capability ID affected by the decision, such as `game-recording/rally-input`; use a parent only for a decision that governs multiple children. Feature pages render the records whose `capabilities` name that page, matched exactly. Fill `originChange` with the Change's slug when the decision was made during a Change's Discuss, which is what a later reader follows back to its branch, pull request, and discussion; leave it empty when it was not. The issue may summarize capability impact. The repository is the decision-record authority.

The schema in `blueprint/src/lib/decision-record.ts` is the sole executable definition, version 2; unknown keys fail validation. `originChange` records provenance, while `supersededBy` links replacements: an App decision ID for an App record. For an archived record it is a decision ID, or the URL of the pull request that retired its rule or removed the capability it describes. Blueprint rendering never creates a second editable decision source.

Set `supersededBy` when a later decision replaces a record, or when a pull request retires an archived rule or removes the capability an archived record describes. Its path stays fixed throughout ordinary delivery and archival.

A record that exists on the merge-base is not rewritten or deleted: `pnpm check:workflow` (`checkDecisionImmutability`) allows an update to `supersededBy` in ordinary work. Correct a record by writing its successor and setting `supersededBy`. An edit the developer approved carries a `Decision-Amend: <id>` trailer, for example `Decision-Amend: APP-0001` or, for an archived record, `Decision-Amend: 0045`, on a commit of the branch; the approval itself follows `WORKFLOW.md`, and the trailer exempts that one record only.

Before changing domain language or a decision, read the affected Feature pages, active Change, code, and tests. Surface contradictions rather than silently rewriting an authority.

Before judging a conflict with in-flight design, read that active Change's working spec and adopted decisions. Compare scope, readers/writers and conflict behavior on both sides; identify the unit each rule governs before declaring a contradiction.
