# Blueprint adapter

Blueprint presents VolleyBro Features, the Design System and decision records. Astro builds the
pages and search index to static assets. `WORKFLOW.md` owns delivery sequencing and gates.

## Current knowledge and writing

Promote verified knowledge through [artifact-lifecycle.md](artifact-lifecycle.md) on the same
branch before the delivery PR. Use the narrowest Feature for capability behavior and constraints
and `DESIGN.md` for shared UI and UX rules. Feature pages render the decision records whose
capability IDs match exactly. Use English for Features, the Design System and decision records.

When a change renames or removes a code identifier, update each mention in Feature pages and in
the `title`, `decision` and `consequences` fields of current decision records in the same PR. The
`context` and `alternatives` fields keep their original wording as the record of the time. Follow
[domain.md](domain.md) for decision edits, including the approval and `Decision-Amend` trailer.
Superseded decision records and `docs/changes/archive/` are history.

`InteractiveFlowchart` renders the registered Mermaid `flowchart` and `graph` diagrams through
Pele. Authored details use source node IDs. Optional authored paths provide ordered node IDs.
Links and images are disabled. Source, node, edge and output limits are enforced. Frontmatter,
init directives, raw HTML, custom styles and classes, links and user-defined edge IDs are rejected.

The decision record validator initializes Zod's locale explicitly so rule-specific messages survive
bundling. Verify `#app-<id>` and `#adr-<id>` links in a browser. The decision timeline opens the
target accordion after hydration and realigns the anchor afterward.

## Deployment

Workers Builds uses `blueprint/` as its root directory and `pnpm --filter blueprint deploy:content`
as its deploy command. This builds the site and deploys the assets with the pinned `cf` CLI and
`blueprint/cloudflare.config.ts`. The Worker version is tagged with the source commit SHA.

Read the install, build and deploy commands back from Workers Builds before a deployment change
merges. Validate locally with `pnpm --filter blueprint build` and, from `blueprint/`,
`pnpm exec cf deploy dist --mode production --dry-run`.
