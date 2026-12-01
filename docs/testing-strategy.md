# Testing Strategy

This document defines which tier a test belongs to, what it may replace, and where it lives. Consult it before writing a new test file. The decisions behind it are ADR-0085 to ADR-0092 and ADR-0140 in `blueprint/content/decisions/`.

See also: [Maintenance Policy](./maintenance-policy.md)

---

## Test Tiers

A test's tier follows from what it touches, not from its folder or its entry point (ADR-0085, ADR-0140). The file name states the tier, and `pnpm check:workflow` fails on a test file whose suffix does not match its directory (ADR-0091).

| Tier        | What it touches                                                                             | File                                                         | Runs with                                            |
| ----------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------- |
| Unit        | One process, no I/O, however many real collaborators                                        | `*.test.ts(x)` beside the code in `src/`                     | `pnpm test` (Jest `backend` and `frontend` projects) |
| Integration | At least one real out-of-process dependency, the database here, and proving it is the point | `*.itest.ts` under `test/integration/api/` or `persistence/` | `pnpm test:integration` (Jest `integration` project) |
| End-to-end  | A real client, the web app in a browser or a mobile app, against a deployed backend         | `*.e2e.ts` under `test/e2e/`                                 | `pnpm test:smoke` (Playwright)                       |

End-to-end tests cover critical paths only, one suite per client. The production smoke test is the subset tagged `@smoke`, run by `pnpm test:smoke` against `PRODUCTION_ALIAS` after promotion; it uses a real session a person established once and never a test-only sign-in path. That path is for end-to-end tests outside production and must never reach production. A check against a deployed backend is an end-to-end test even when it sends HTTP requests without opening a page (ADR-0140).

```mermaid
flowchart TB
    subgraph stack["Request stack"]
        direction TB
        P["Presentation<br/>(React components)"]
        R["API Route<br/>(src/app/api/**/route.ts)"]
        C["Controller<br/>(src/interface/controllers)"]
        U["UseCase<br/>(src/applications/usecases)"]
        Repo["Repository<br/>(src/infrastructure/db)"]
        DB[("MongoDB")]
        P --> R --> C --> U --> Repo --> DB
    end

    unit["unit<br/>Jest, no I/O"] -.->|"one layer at a time"| stack
    api["integration api/<br/>through a route"] ==> R
    api ==> DB
    persistence["integration persistence/<br/>at a repository or use case"] ==> Repo
    persistence ==> DB
    visual["visual<br/>Storybook / PR screenshots"] -.->|"pixels of"| P
    e2e["end-to-end<br/>Playwright, incl. @smoke"] -.->|"in a browser"| P
    e2e -.-> R
```

### Deviations from Playwright best practice

The production smoke test departs from Playwright's defaults on purpose:

- **No Firefox.** Only Chromium and WebKit run; WebKit covers the cookie behaviour of the iOS app.
- **One shared read-only account, no test isolation.** Every run signs in as the same account and reads the same team. A manual edit of that team reads as a regression and triggers a rollback.
- **No trace, video or screenshot in CI.** The job holds a session secret, so it uploads no artifact; failures are read from the console report.

---

## Test Value

A test earns its maintenance cost only by protecting observable behaviour, a credible regression, or an independent contract. The `test-audit` skill (`.agents/skills/test-audit/`) holds the method, read through [its adapter](agents/test-audit.md); this section is the rule it serves. Review applies those rules at the Pre-PR gate; Apply relies on this section.

**Before writing a test,** answer five questions; a missing answer means the test is not written yet:

1. What observable behaviour, invariant, or contract does it protect?
2. What credible regression makes it fail?
3. Why does existing coverage not catch that failure already? Each contract has one owner test at the tier this document assigns; another tier needs a risk of its own.
4. Does it need a production seam — an export, flag, or hook — that no production caller needs? Then test at the real boundary instead.
5. Does a fixture, helper, or handler for it already exist in `test/support/`? Reuse it.

A test that asserts values it built itself, restates the implementation, or would break under a behaviour-preserving refactor fails the gate. A regression test must fail on the code before the fix.

**Before deleting or moving a test,** record what it can detect, which test now owns that contract (the keeper), or why no contract exists. A shard of a Change that deletes or moves tests follows the skill's campaign: a per-test ledger, a keeper per contract, and a preservation review in which each contract left to its keeper is proven by one deliberate mutation of the production code that turns the keeper red. The ledger becomes the Review tab's deletion table. Per-file coverage shows code still runs; only the mutation shows a broken contract is still caught.

---

## Unit Tests

### What a unit test may replace

A unit test replaces only what is out of process — the network and the database — and framework runtime its environment cannot run, such as the Next router under jsdom (ADR-0086). Everything else stays real.

| Layer                                     | School    | What to replace                                   | What stays real                              |
| ----------------------------------------- | --------- | ------------------------------------------------- | -------------------------------------------- |
| Entity (`src/entities/`)                  | Classical | Nothing                                           | Everything                                   |
| UseCase (`src/applications/`)             | Classical | Repository and service ports                      | Entity logic, use-case orchestration         |
| Infrastructure (`src/infrastructure/`)    | Classical | Nothing: mapping and error translation are pure   | Mapping between documents and entities       |
| Controller (`src/interface/controllers/`) | London    | Use cases                                         | Controller orchestration                     |
| API route (`src/app/api/`)                | Classical | Controllers, the database connection, the session | Request parsing, validation, error responses |
| Component and hook (`src/components/`)    | Classical | HTTP, intercepted with MSW; `next/navigation`     | Child components, hooks, the Redux store     |

**Classical (state verification)** asserts on the output or resulting state after exercising the code with real collaborators. It is the default.

**London (behaviour verification)** asserts that the code called the right collaborator with the right arguments. Controllers are the one exception that uses it, because a controller today only forwards to one use case; they move to real use cases when controllers take over request parsing and mapping.

Repository query and write behaviour is proven in `persistence/` integration tests, not against a stubbed driver (ADR-0090). A jsdom limitation that forces a mock of the repository's own code is named in the test file where it happens.

### Answering HTTP with MSW

`test/support/msw/server.ts` is one MSW server for the `frontend` project. A test adds its handlers with `server.use(http.get(...))`, and they are dropped after each test. A request no handler answers fails the test.

- MSW matches a path and ignores its query string; read `new URL(request.url).searchParams` inside the handler to assert it.
- To hold a request in flight, await `deferred()` from `@test/support/gates` in the handler and call its `release` from the test; `delay("infinite")` never answers.
- A test that renders a real SWR hook wraps it in `SwrIsolation` from `@test/support/react/swr-isolation`, so one test's cached response never answers another.
- `jest.useFakeTimers()` stops MSW from answering; use `jest.useFakeTimers({ doNotFake: ["nextTick"] })`.

### API routes

Each API route whose handler the repository writes has exactly one unit test file, `__tests__/route.test.ts` beside its `route.ts`, holding every unit case for that route (ADR-0089). Request-schema rejections belong there: validation completes before any use case runs, so a case asserting the 400 `VALIDATION` response and that the controller was not called also shows nothing was written.

A route whose handler a library generates whole, such as the Better Auth catch-all, has no unit test (ADR-0089).

Mock the controller module, `@/infrastructure/db/mongoose/connect-to-mongodb`, and `@/lib/auth` for routes behind `withAuth`; build requests with `routeRequest` from `@test/support/http/route-request`. After `jest.resetModules()`, import error classes again alongside the route, or `instanceof` in the error handler will not recognise them.

---

## Integration Tests

Integration tests run against a disposable instance of the production database engine and topology (ADR-0087): one in-memory replica set (`MongoMemoryReplSet`) for each test run, with a fresh database for each test file. The replica set supports transactions, so a write that must be atomic can be proven here. Auth services stay DI doubles: `useFakeAuth` from `test/integration/support/auth.ts` rebinds them in the container.

Blueprint's Cloudflare D1 cache has its own persistence contract test at `blueprint/test/integration/persistence/`; it runs against Node's real in-memory SQLite engine, applies the checked-in EmDash D1 migration, and is included in the Blueprint verification lane. This keeps SQL, migration schema, cache expiry and permanent merge-SHA behavior on a real SQL boundary without involving the app's MongoDB topology.

Blueprint query-cost verification is a measurement method, not a test tier; see [the Blueprint adapter](agents/blueprint.md#static-change-delivery).

The directory says what a test proves (ADR-0088):

- **`test/integration/api/`** — assertions that depend on a real database read or write reached through a route. Arrange and read data only through routes and repository interfaces, never through the driver, a Mongoose schema, or a helper that writes through them.
- **`test/integration/persistence/`** — database behaviour itself, entering at a repository or use case. These tests may use the driver directly.
- **`test/integration/support/`** — helpers, with no tier suffix.

A route test whose assertion does not depend on the database is a route unit test instead.

Collections the models own are emptied after each test. A test that writes to a collection no model owns uses a name of its own.

**What needs a real sign-in.** Only rendered auth-gated pages do. Server behaviour runs through `test/integration/` with `useFakeAuth`; client logic runs in the jsdom `frontend` project. For real-device acceptance, deploy to the test project as [the release runbook](release-runbook.md#test-project-deployment) describes.

---

## Frontend Testing Split

Frontend component tests are split across two tools with distinct responsibilities.

### Jest + React Testing Library (behavioral)

- Test user interactions, conditional rendering, and accessibility (`jest-axe`)
- Assert on visible output and DOM state — not on CSS classes or computed styles
- Query by role or text first; reach for a kebab-case `data-testid` only for a structural element with no accessible role, and add it when the component or its skeleton is created
- **No CSS assertions**: Tailwind class names change independently of visual output; asserting on them creates false negatives and false positives

### Storybook (visual review)

- Stories are the component catalogue and living documentation; the static-assets Cloudflare Worker `volleybro-storybook` (`.storybook/wrangler.jsonc`) deploys `main` and a preview for every other branch. Workers Builds builds only pushes that touch one of the watch paths set on its Cloudflare triggers, so a docs-only pull request gets no new preview
- In the toolbar, every story can switch between the viewports `.storybook/preview.tsx` defines. A story that pins one width sets `globals.viewport`, which locks the toolbar
- No hosted pixel diff runs (ADR-0151). Visual changes are reviewed in the Storybook preview and in the PR screenshots `WORKFLOW.md` requires
- A story renders the real component; it never retypes a component's copy or structure (ADR-0152)
- Stories do **not** include `play()` functions — Storybook is not used for interaction testing
- `fn()` from `storybook/test` is used only for action spying in the Actions panel, not for assertions
- The behavioral ↔ visual split is intentional: Jest + RTL owns interactions, Storybook and PR screenshots own appearance

**Why the split?** CSS assertions in Jest are brittle — a class rename breaks the test with no actual visual difference. Rendered stories and screenshots show what a reviewer actually sees. Adding play functions to stories would duplicate the behavioral coverage that Jest + RTL already provides.

`.storybook/main.ts` imports `next/dist/server/node-environment-baseline.js` before Next's server modules because those modules capture `AsyncLocalStorage` when they load, and Storybook does not install it as Next's CLI does. `.storybook/preview.tsx` uses the same Saira and Noto Sans TC options as `app/layout.tsx` and attaches their font variables to `document.documentElement`, where the `:root`-declared `--font-sans` can resolve them.

---

## Test Support Code

Shared test code lives under `test/support/`, outside `src/`, so production tooling ignores it, and `jest.config.ts` leaves `test/` out of coverage. Import it as `@test/support/...`. It is sorted by what a helper is, not by which test uses it:

| Directory   | Holds                                                                                                                                                                                                                                                                     | Example                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `fixtures/` | Builders that return domain data, `createX(overrides?)`                                                                                                                                                                                                                   | `createGame`                                                       |
| `doubles/`  | Mock repositories and services for use-case tests                                                                                                                                                                                                                         | `createMockTeamRepository`                                         |
| `msw/`      | The MSW server and handlers for this application's own API                                                                                                                                                                                                                | `answerEntries`                                                    |
| `react/`    | Render wrappers and providers                                                                                                                                                                                                                                             | `SwrIsolation`, `renderEditingGame`                                |
| `http/`     | Request builders for route tests                                                                                                                                                                                                                                          | `routeRequest`                                                     |
| `dom/`      | Walkers over rendered output                                                                                                                                                                                                                                              | `collect`                                                          |
| `storage/`  | Seeders for browser storage                                                                                                                                                                                                                                               | `seedActiveTeamPreference`                                         |
| (root)      | `gates.ts` holds MSW responses; `git-fixture.js` initialises repositories and commits files for script tests; `release-controls-fixture.js` builds the release CLI's repository and stubs; `pending-writes.ts` drives a store's pending write until retries are exhausted | `deferred`, `commitFiles`, `fixture`, `exhaustPendingWriteRetries` |

`test/setup/` wires Jest and no test imports it. `test/integration/support/` needs the database driver, so only integration tests import it.

The root Jest `moduleNameMapper` resolves relative `.js` specifiers to TypeScript sources for migration scripts loaded by `ts-node/esm`. Each integration file connection sets both its database name and MongoDB `appName`; set server-wide failpoints only through `test/integration/support/failpoint.ts`'s `withFailPoint`.

A helper starts inside the test file that needs it. When a second test file needs the same one, move it into `test/support/` and delete both copies; never copy it. Look in `test/support/` before writing any helper.

---

## Mock Boundaries

Defines what belongs in shared setup files versus inline per-test mocks.

### Setup Files

Jest setup files live under `test/setup/`; only `jest.config.ts` stays at the repository root (ADR-0091).

| File                                 | What it does                                                                                                                                                                                                                                                                                                                                      | Used by               |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `test/setup/shared.ts`               | Silences known third-party warnings                                                                                                                                                                                                                                                                                                               | backend, frontend     |
| `test/setup/backend.ts`              | Replaces `next/server` and `next/headers`, and `connectToMongoDB` with a resolved no-op that `withErrorHandler` awaits; the database driver itself is not stubbed                                                                                                                                                                                 | backend               |
| `test/setup/frontend.ts`             | Browser APIs jsdom lacks (`matchMedia`, `ResizeObserver`, `IntersectionObserver`, pointer capture, `setImmediate`) or computes differently (an unset `transform` reads `"none"`, as in browsers, for vaul); `next/link` and `next/image`; `jest-dom` and `jest-axe`; starts the MSW server and releases held `gates.ts` responses after each test | frontend              |
| `test/setup/integration.global.ts`   | Starts the run's replica set in Jest's own process and passes its URI to the workers                                                                                                                                                                                                                                                              | integration           |
| `test/setup/integration.teardown.ts` | Stops the replica set                                                                                                                                                                                                                                                                                                                             | integration           |
| `test/setup/integration.ts`          | Connects each test file to a database of its own, empties model collections between tests, drops the database at the end; makes `@/lib/auth` and `next/headers` importable                                                                                                                                                                        | integration           |
| `test/setup/integration.preload.js`  | Exposes `globalThis.AsyncLocalStorage` before any module loads, because Next's server modules capture it at import time                                                                                                                                                                                                                           | integration (preload) |

The replica set starts in global setup because the driver that initiates it cannot complete its handshake inside a Jest test environment; one server per run also keeps the run short. The integration project does **not** load `backend.ts`: it needs the real driver.

**Rule:** A mock belongs in a setup file when _every_ test in that project needs it to run at all. Browser API stubs and database connection setup qualify. Business-logic fakes do not.

### Inline Mocks (per test or per file)

- Repository ports (use-case tests)
- Use cases (controller tests)
- Controllers and the session (route tests)
- Any mock whose behavior varies between test cases

**Rule:** If the mock's return value changes between tests, keep it inline. Do not reach into setup files to configure per-test behavior — it makes tests order-dependent and hard to read.

---

## Story Coverage Requirements

| Layer                                | Story required                              | Story location          |
| ------------------------------------ | ------------------------------------------- | ----------------------- |
| `ui/`                                | **Yes** — every component                   | `src/stories/ui/`       |
| `custom/`                            | **Yes** — cross-domain composites           | `src/stories/custom/`   |
| `{domain}/` (e.g., `team/`, `user/`) | Optional — layout-sensitive only (ADR-0152) | `src/stories/{domain}/` |

New components in `ui/` and `custom/` must include a Storybook story before the PR is merged. ADR-0152 sets when a domain component may have one.

---

## Where Tests Run

CI runs every check when a pull request is opened, reopened, or updated with new commits (ADR-0092). GitHub delivers title, body, and base changes as `edited` events, which run only the separate `PR metadata` workflow. When the new protected base contains commits missing from the PR branch, strict required checks block the merge until the branch is brought up to date. That update emits `synchronize` and runs full CI against the new base. To cover retargeting an already up-to-date branch, `PR metadata` rejects an unchanged head with any PR CI run created at or before the most recent retarget. Push a new commit to obtain fresh verification for the new base. The local gates are defined in `WORKFLOW.md`'s Repository profile; `pnpm verify:all --dry-run` prints which lanes a diff runs. The integration tests download a `mongodb-memory-server` binary on first run.

Each run replaces `.verify-logs/` with every lane's full output (`<lane>.log`, gitignored); read it rather than rerunning a failed gate. A Jest lane whose worker crashes with `SIGSEGV` reruns once on its own, and the summary says so.

`jest.config.ts` excludes `.next/` from Jest's module map because `pnpm verify:all` may build the app while integration tests run, rewriting that directory as workers scan it. The verifier runs the app and Blueprint Jest lanes after parallel lanes because component tests use real timers and Blueprint workers can compete with build lanes; CI gives those suites separate runners.

---

## Quick Reference

| I am writing a…                          | File                                        | School    | Replace                         |
| ---------------------------------------- | ------------------------------------------- | --------- | ------------------------------- |
| Entity (pure logic)                      | `*.test.ts` in `src/entities/`              | Classical | Nothing                         |
| Use case                                 | `*.test.ts` in `src/applications/`          | Classical | Repository and service ports    |
| Document ↔ entity mapping                | `*.test.ts` in `src/infrastructure/`        | Classical | Nothing                         |
| Controller                               | `*.test.ts` in `src/interface/controllers/` | London    | Use cases                       |
| API route request handling               | `__tests__/route.test.ts` beside `route.ts` | Classical | Controller, connection, session |
| React component or hook (behavior)       | `*.test.tsx` beside the component           | Classical | HTTP (MSW), `next/navigation`   |
| A database read or write through a route | `test/integration/api/*.itest.ts`           | Classical | Auth services (DI doubles)      |
| Repository or transaction behaviour      | `test/integration/persistence/*.itest.ts`   | Classical | Auth services (DI doubles)      |
| React component (visual)                 | Storybook story                             | —         | —                               |
| New `ui/` or `custom/` component         | Story **required**                          | —         | —                               |
| New domain component                     | Story optional, layout-sensitive only       | —         | —                               |

**Do:** Assert on rendered output and resulting state.  
**Don't:** Assert on CSS class names or implementation call order (unless Controller layer).
