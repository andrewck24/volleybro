# VolleyBro

VolleyBro is a volleyball team management and match recording PWA. The stack and its Clean Architecture layering are legible from `package.json` and the `src/` tree; current capability knowledge lives in `blueprint/content/features/`.

Read [`WORKFLOW.md`](WORKFLOW.md) before intake, planning, implementation, review, handoff, or archive work. It is the canonical provider-neutral delivery contract and owns lifecycle sequencing, the Pre-PR gate that precedes every pull request, and every human gate; its repository adapters live in `docs/agents/`.

- [`CONTRIBUTING.md`](CONTRIBUTING.md) — how to work in this repository: branches, commits, pull requests, writing, commands, worktrees, Changesets.
- [`CODING_STANDARDS.md`](CODING_STANDARDS.md) — the judgement rules code review applies.
- [`docs/testing-strategy.md`](docs/testing-strategy.md) — what to test at which layer.
- [`docs/maintenance-policy.md`](docs/maintenance-policy.md) — dependency and deprecation policy.
- `node_modules/next/dist/docs/` — the Next.js documentation for the installed version; read the relevant guide before using a Next.js API, since the version may be newer than what you remember.
- [`PRODUCT.md`](PRODUCT.md) — product purpose, users, positioning and constraints.
- [`DESIGN.md`](DESIGN.md) — layout, components, detail and alignment, and design tokens.

Before invoking a skill, read the adapters its row in [`docs/agents/skill-adapters.md`](docs/agents/skill-adapters.md) names, if it has one; repository gates and those adapters govern the skills.
