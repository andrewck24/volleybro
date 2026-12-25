# Blueprint adapter

Blueprint presents VolleyBro Features, the Design System and decision records. Astro builds the pages and search index to static assets. `WORKFLOW.md` owns delivery sequencing and gates.

## Current knowledge and writing

Blueprint records only the main decisions about a feature: the behaviour a user notices, the constraints a future change could break and the accepted limits. An open problem goes to an issue, never to a page. Implementation details belong in the code and its tests.

Before the Pre-PR review, assess observable behaviour, capability constraints and reusable UI and UX rules, and promote only supported knowledge on the delivery branch. Use the narrowest Feature for capability behavior and constraints and `DESIGN.md` and its explicit supplements for shared UI and UX rules, which Blueprint presents. Record each page left unchanged and why in the pull request. PR feedback that changes behaviour or constraints updates this knowledge on the same branch before G2 is asked again. The branch describes the intended merged state, which becomes current when it merges. Keep tracker IDs, workspace, claim and retry state and transcripts out of Blueprint prose.

Feature pages render the decision records whose capability IDs match exactly. Use English for Features, the Design System and decision records.

Author a flowchart in Mermaid source. Only a layered diagram whose top-down order the layout cannot hold is a static SVG instead.

When a change renames or removes a code identifier, update each mention in Feature pages and in the `title`, `decision` and `consequences` fields of current decision records in the same PR. The `context` and `alternatives` fields keep their original wording as the record of the time. Follow [domain.md](domain.md) for decision edits, including the approval and `Decision-Amend` trailer. Superseded decision records and `docs/changes/archive/` are history.

Verify `#app-<id>` links in a browser.

## Deployment

Workers Builds uses `blueprint/` as its root directory. Each deploy command builds the site and uploads its assets with the pinned `cf` CLI and `blueprint/cloudflare.config.ts`:

- A push to `main` runs `pnpm --filter blueprint deploy:content`, which deploys production. The Worker version is tagged with the source commit SHA.
- A push to any other branch that the preview watch paths match runs `pnpm --filter blueprint deploy:preview`, which creates or updates the preview named after the branch and leaves production alone. `deploy:preview` compares the whole branch with its merge base on `main`, and builds and deploys nothing when no file the preview reads differs; when it cannot compare, it deploys ([`scripts/preview-scope.ts`](../../scripts/preview-scope.ts)). Cloudflare comments the preview's URL on the pull request and serves it with `X-Robots-Tag: noindex`.

Two files stop a wrong command in the build settings from publishing a branch, as long as the root directory is `blueprint/`. `blueprint/cloudflare.config.ts` refuses `cf deploy` in a Workers build of any branch but `main`. `blueprint/wrangler.jsonc` exists only to refuse `wrangler` uploads, which do not read the first file. Neither file stops a command that points elsewhere with `--config` or `--cwd`, or a `wrangler` command that uploads nothing, such as `wrangler versions deploy`.

Workers Builds stores the build settings, watch paths included, once for production and once for previews, and each existing Preview keeps its own copy. [`scripts/build-inputs.ts`](../../scripts/build-inputs.ts) holds the paths that each preview reads, and no watch path list is narrower than it. The production include list holds its `DEPENDENCY_INPUTS` and `BLUEPRINT_INPUTS`. The preview settings hold the same include list and also exclude `blueprint/content/features/*` and `blueprint/content/decisions/*`: after a push that changes only those, the branch's preview is missing or out of date.

When the build starts to read another file outside `blueprint/`, add it to `BLUEPRINT_INPUTS`, and add it to both include lists before the merge, or a change to that file alone deploys nothing. A preview settings change reaches the existing Previews only with `cf builds workers edit --patch-existing-previews true`.

Read the install, build and deploy commands back from Workers Builds before a deployment change merges. Validate locally with `pnpm --filter blueprint build` and, from `blueprint/`, `pnpm exec cf deploy dist --mode production --dry-run`. `cf previews deploy --dry-run` checks only its arguments.
