# Coding standards

These are the rules the standards axis of Pre-PR code review applies to a diff. Each is a judgment no tool makes: a rule a tool can check belongs in the tool's configuration, not here. A standard the reviewer should apply but cannot find here does not exist yet — add it here first.

The rules a writer applies while writing live where that writer reads them, and review reaches them through these pointers:

- decision records and Blueprint pages — [`docs/agents/blueprint.md`](./docs/agents/blueprint.md);
- commits and pull requests — [`CONTRIBUTING.md`](./CONTRIBUTING.md). Review cannot apply these: it sees commit subjects only, and the pull request does not exist yet.

## Comments

New code carries no comments, doc comments included. A comment is a claim nothing checks, so what it would say goes where the compiler, a test or the tracker holds it:

- **A rule about a value** becomes a type. A string that must already be normalized is a branded `NormalizedEmail`, not a parameter named `normalizedEmail`.
- **The reason for a branch** becomes a guard clause on a named predicate: `if (!isSeatHeldByInvitation(seat)) return alreadyOnRoster();`.
- **The meaning of a number** becomes a named constant, exported once and imported wherever that number appears.
- **An invisible constraint** (an ordering requirement, a platform limit, a browser quirk) becomes a test whose name states the constraint, so removing it fails the suite.
- **Why an alternative was rejected** goes in a decision record when it meets the record threshold, otherwise in the commit body. Source does not cite either.
- **Work left undone** becomes a GitHub issue, linked from the pull request body. Source carries no TODO, FIXME, HACK or XXX marker.
- **A lint rule that does not fit** is answered by removing the reason: a Testing Library query instead of node access, a generic instead of `any`, a stable dependency instead of an empty array. Only when the rule cannot apply to a file without weakening what it proves, turn the rule off for that file in `.oxlintrc.json` with a file-specific override.

Oxlint enforces this rule in JavaScript and TypeScript. A disable or enable directive cannot turn it off: the rule reports it on line 1, before the directive takes effect. In other files (CSS, MDX, Astro) review enforces it.

## No volatile references in source

Issue IDs and ticket numbers belong in commit trailers and pull-request bodies, never in source, comments included. The tracker may archive or delete an issue; the source outlives it.

## Naming

- File suffixes: `.usecase.ts` for use cases, `.mongo.ts` for repository implementations.
- Variables and functions: `camelCase`; booleans take an `is`/`has`/`can` prefix; event handlers a `handle` prefix; constants are `UPPER_SNAKE_CASE`.

## Domain types at the boundary

A change to a domain type starts in `src/entities/`, then updates the matching `*ResponseSchema` in `src/lib/features/*/types.ts` to the controller output. `*View` types stay inferred with `z.infer`, presentation code and boundary tests use them, and casts that become unnecessary go. A diff that changes or renames entity fields carries the schema and view updates, or the pull request says why the boundary needs none.

## File placement

`src/app` holds only files Next.js gives a meaning by name, such as `page`, `layout`, `default`, `error`, `route` and metadata files like `robots.ts`, with their `__tests__`. A route file composes; the UI it renders is defined elsewhere. Components go under `src/components/`, in the layer [Components](./blueprint/content/features/platform/design-system/components/index.mdx) assigns; hooks go in `src/hooks/`, and browser utilities go in `src/lib/`. Follow [Clean architecture](./blueprint/content/features/platform/clean-architecture/index.mdx) for shared and server logic. `globals.css`, `sw.ts`, `serwist-provider.tsx` and `apple-splash/devices.ts` predate this rule and are not precedent.

## Tests

A test sits at the layer [`docs/testing-strategy.md`](./docs/testing-strategy.md) assigns it, mocking only what that layer's school says to mock.

The Standards review checks that tier, what is mocked, call-shape assertions (asserting which internal function ran or with what arguments instead of the observable result) against the layer's school, and that document's Test Support Code rules. Whether a test has value, duplicate proof and missing tests belong to the [test audit](.agents/skills/pre-pr-review/SKILL.md#test-audit).

## Delivery checks

What a delivery check over the workflow, the Blueprint or its documents enforces is stated only in its failure message and its test; a check that only requires or forbids wording in another document is removed. Checks on the product's own code are outside this rule.

## Correctness, load, leanness and security

Review checks correctness, behavior under expected load (races, work repeated per caller, unbounded growth), leanness and security, using `security-review` when available.

Leanness means nothing beyond what the spec needs and nothing written twice: no dead code, unused options, speculative features or duplicated helpers; existing code reused before new code is written; and each rule stated in one document, which others point to instead of restating it. This definition serves every review that checks leanness, of a spec as well as of a diff.

### Multi-write and cross-aggregate writes

For a diff that writes more than once, name the persisted state after each of a mid-batch failure, a race and a retry, and cite the test (path and case) proving each outcome. Follow the whole write path, including unmatched operations and error translation that can drop the MongoDB driver's `TransientTransactionError` or `UnknownTransactionCommitResult` labels. For cross-aggregate writes, cite [APP-0083](./blueprint/content/decisions/APP-0083-cross-aggregate-writes-run-in-one-transaction.json) and check the diff against it.

### Authorization and data ownership

For a diff touching permissions or data ownership, list who may act, whose data is accessed or written, and what happens if identity or role changes after the check. Cite the test (path and case) proving that edge, including delayed or offline work when present.
