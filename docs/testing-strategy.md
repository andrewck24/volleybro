# Testing Strategy

Choose the test tier, replacement boundaries and file location before writing a new test.

## Test Tiers

Choose a tier by the dependencies the test actually touches. Use the corresponding file suffix and location.

| Tier        | What it touches                                                                             | File                                                                                           | Runs with                                                              |
| ----------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Unit        | One process, no I/O, however many real collaborators                                        | `*.test.ts(x)` beside the code in `src/`                                                       | `pnpm test` (Vitest `backend` and `frontend` projects)                 |
| Integration | At least one real out-of-process dependency, the database here, and proving it is the point | `*.itest.ts` under `test/integration/api/` or `persistence/`                                   | `pnpm test:integration` (Vitest `integration` project)                 |
| End-to-end  | A real browser and application backend, isolated or deployed                                | `*.functional.ts` under `test/functional/` (isolated); `*.e2e.ts` under `test/e2e/` (deployed) | `node scripts/run-functional-e2e.ts` or `pnpm test:smoke` (Playwright) |

Tests of `scripts/` live in `scripts/__tests__/` and run with `pnpm test:workflow`, also when they need a database; `test/integration/` holds only tests of the app.

End-to-end tests cover critical paths only. Keep isolated authenticated browser tests separate from deployed smoke tests; direct HTTP against a deployed backend is also end-to-end testing.

Tag only the production smoke subset `@smoke`. Keep it read-only and use its shared team and existing real session. Run only Chromium and WebKit, which covers iOS cookie behaviour. Keep test-only sign-in outside production. See the [production smoke contract](release-contract.md#post-promotion-acceptance).

---

## Test Value

A test earns its maintenance cost only by protecting observable behaviour, a credible regression, or an independent contract. Follow the [test-audit adapter](agents/test-audit.md) during review.

**Before writing a test,** answer five questions; a missing answer means the test is not written yet:

1. What observable behaviour, invariant, or contract does it protect?
2. What credible regression makes it fail?
3. Why does existing coverage not catch that failure already? Each contract has one owner test at the tier this document assigns; another tier needs a risk of its own.
4. Does it need a production seam — an export, flag, or hook — that no production caller needs? Then test at the real boundary instead.
5. Does a fixture, helper, or handler for it already exist in the matching test support directory? Reuse it.

A test that asserts values it built itself, restates the implementation, or would break under a behaviour-preserving refactor fails the gate. A regression test must fail on the code before the fix.

Do not assert on implementation call order outside controller tests.

**Before deleting or moving a test,** record what it can detect, which test now owns that contract (the keeper), or why no contract exists. A shard that deletes or moves tests follows the skill's campaign: a per-test ledger, a keeper per contract, and a preservation review in which each contract left to its keeper is proven by one deliberate mutation of the production code that turns the keeper red. Include the ledger as the deletion table in the review.

---

## Unit Tests

### What a unit test may replace

A unit test replaces only what is out of process — the network and the database — and framework runtime its environment cannot run, such as the Next router under jsdom. Everything else stays real.

| Layer                                     | School    | What to replace                                   | What stays real                              |
| ----------------------------------------- | --------- | ------------------------------------------------- | -------------------------------------------- |
| Entity (`src/entities/`)                  | Classical | Nothing                                           | Everything                                   |
| Shared (`src/shared/`)                    | Classical | Nothing                                           | Everything                                   |
| UseCase (`src/applications/`)             | Classical | Repository and service ports                      | Entity logic, use-case orchestration         |
| Infrastructure (`src/infrastructure/`)    | Classical | Nothing: mapping and error translation are pure   | Mapping between documents and entities       |
| Controller (`src/interface/controllers/`) | London    | Use cases                                         | Controller orchestration                     |
| API route (`src/app/api/`)                | Classical | Controllers, the database connection, the session | Request parsing, validation, error responses |
| Component and hook (`src/components/`)    | Classical | HTTP, intercepted with MSW; `next/navigation`     | Child components, hooks, the Redux store     |

**Classical (state verification)** asserts on the output or resulting state after exercising the code with real collaborators. It is the default.

**London (behaviour verification)** asserts that the code called the right collaborator with the right arguments. Controllers are the one exception that uses it, while they only forward to a use case. Use real use cases once controllers own request parsing and mapping.

Repository query and write behaviour is proven in `persistence/` integration tests, not against a stubbed driver. A jsdom limitation that forces a mock of the repository's own code is named in the test file where it happens.

### Answering HTTP with MSW

Register each test’s handlers with `server.use` from `@test/support/msw/server` and handle every request the test makes.

- MSW matches a path and ignores its query string; read `new URL(request.url).searchParams` inside the handler to assert it.
- To hold a request in flight, await `deferred()` from `@test/support/gates` in the handler and call its `release` from the test; `delay("infinite")` never answers.
- A test that renders a real SWR hook wraps it in `SwrIsolation` from `@test/support/react/swr-isolation`, so one test's cached response never answers another.
- Under `vi.useFakeTimers()` an MSW response takes real event-loop turns, so wait for the timer the code schedules (`vi.waitFor` on `vi.getTimerCount()`) before advancing it.

### API routes

Each API route whose handler the repository writes has exactly one unit test file, `__tests__/route.test.ts` beside its `route.ts`, holding every unit case for that route. Request-schema rejections belong there: validation completes before any use case runs, so a case asserting the 400 `VALIDATION` response and that the controller was not called also shows nothing was written.

A route whose handler a library generates whole, such as the Better Auth catch-all, has no unit test.

Mock the controller module, `@/infrastructure/db/mongoose/connect-to-mongodb`, and `@/infrastructure/auth/auth` for routes behind `withAuth`, and `@/infrastructure/auth/services` for routes that authorize the caller themselves; build requests with `routeRequest` from `@test/support/http/route-request`. After `vi.resetModules()`, import error classes again alongside the route, or `instanceof` in the error handler will not recognise them.

---

## Integration Tests

Use the engine and topology of the production database in a disposable instance, including real transactions when testing atomic writes. Replace the auth services with `useFakeAuth` from `test/integration/support/auth.ts`. The integration setup file wraps `@/infrastructure/auth/services` in a spy, which keeps the real services until `useFakeAuth` overrides them; a `vi.mock` in the helper would register after a test had already imported its route.

The directory says what a test proves:

- **`test/integration/api/`** — assertions that depend on a real database read or write reached through a route. Arrange and read data only through routes and repository interfaces, never through the driver, a Mongoose schema, or a helper that writes through them.
- **`test/integration/persistence/`** — database behaviour itself, entering at a repository or use case. These tests may use the driver directly.
- **`test/integration/support/`** — helpers, with no tier suffix.

A route test whose assertion does not depend on the database is a route unit test instead.

Use a unique name for any collection no model owns: only model collections are emptied between tests.

**What needs a real sign-in.** Rendered auth-gated pages need a real session. Server behaviour runs through `test/integration/` with `useFakeAuth`; client logic runs in the jsdom `frontend` project. For real-device acceptance, deploy to the test project as [the release runbook](release-runbook.md#test-project-deployment) describes.

## Isolated Authenticated Functional Tests

Use `test/functional/` when the contract crosses the browser, real application HTTP routes, Better Auth session validation, and persistent database changes. The initial test proves anonymous denial, owner and outsider sessions, authenticated team creation through the UI, unauthorized read and write rejection, and persistence after reload. It does not test Google OAuth, the deployed app, or real-device browser behaviour. Keep the narrower Vitest tests and the deployed read-only production smoke unchanged.

The suite runs the application as a loopback-only Next.js development server against a disposable MongoDB replica set. A separate test-only Better Auth instance uses Test Utils to create two synthetic users with BSON ObjectId identifiers in the disposable database and verify their persisted records before creating signed sessions. Its plugin is never imported by the application or registered as an HTTP endpoint. Use an independently created per-run secret, synthetic Google configuration placeholders, and separate browser contexts. Never reuse production or staging credentials, cookies, databases, or account records.

Run in a clean disposable checkout without any dotenv files. Use the locked package dependencies and the supported MongoDB runtime and Chromium required by the test host. The approved isolated runner caches these inputs before the no-network test process starts; for a fresh local disposable checkout, install them first:

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
node scripts/run-functional-e2e.ts
```

A Linux host may need browser runtime packages provisioned separately before running the suite. Do not give the functional suite root privileges or access to cloud credentials. The runner starts its own database, creates its own synthetic identities, and cleans up the app and database on exit; do not point it at an already running database or app. The job controller may expose only the fixed `functional_checkpoint` stage names, numerical HTTP status and aggregate result/timing; do not publish raw browser output or session material.

To add a critical authenticated flow, reuse the fixture and test only the cross-boundary behaviour that narrower tests cannot prove. Record positive and negative authorization evidence where relevant. A failed session, fixture read, or access assertion fails the run; fix the cause instead of bypassing authentication or relaxing the assertion. No production auth option, release gate, or deployed smoke setup changes are needed.

---

## Frontend Testing Split

### Vitest + React Testing Library (behavioral)

- Test user interactions, conditional rendering, and accessibility (`jest-axe`)
- Assert on visible output and DOM state. Do not assert on CSS classes or computed styles, since selectors and style rules can change independently of the rendered result.
- Query by role or text first; reach for a kebab-case `data-testid` only for a structural element with no accessible role, and add it when the component or its skeleton is created

### Storybook (visual review)

- Set `globals.viewport` only when a story requires a fixed width, because it locks the viewport toolbar
- Review visual changes in the Storybook preview and include the PR screenshots [WORKFLOW.md](../WORKFLOW.md) requires; no hosted pixel-diff service runs
- Storybook deploys as the `volleybro-storybook` Worker: production from `main`, and a preview for a branch that differs from its merge base on `main` in a Storybook input: the stories, the `ui`, `custom`, `brand`, `game` and `layout` components, `.storybook/`, `globals.css`, or a shared dependency or style configuration file ([`scripts/build-inputs.ts`](../scripts/build-inputs.ts)). The two branches of the release pull request build no preview. `pnpm deploy:storybook-preview` is the preview's deploy command
- A change only in `src/hooks/`, `src/lib/`, `src/entities/`, `src/shared/` or `public/` builds no Storybook, so the deployed one can be out of date until its next build. CI does not build Storybook, so a change there that breaks its build is found only then
- A story renders the real component; it never retypes a component's copy or structure
- A story under a domain folder guards a layout risk Vitest cannot verify, and its name states the width or state it guards
- Stories do **not** include `play()` functions — Storybook is not used for interaction testing
- `fn()` from `storybook/test` is used only for action spying in the Actions panel, not for assertions

---

## Test Support Code

Place shared test code under `test/support/` and import it as `@test/support/...`. Group helpers by what they do.

| Directory   | Holds                                                                                                          | Example                                  |
| ----------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `fixtures/` | Builders that return domain data, `createX(overrides?)`                                                        | `createGame`                             |
| `doubles/`  | Mock repositories and services for use-case tests                                                              | `createMockTeamRepository`               |
| `msw/`      | The MSW server and handlers for this application's own API                                                     | `answerEntries`                          |
| `react/`    | Render wrappers and providers                                                                                  | `SwrIsolation`, `renderEditingGame`      |
| `http/`     | Request builders for route tests                                                                               | `routeRequest`                           |
| `dom/`      | Walkers over rendered output                                                                                   | `collect`                                |
| `storage/`  | Seeders for browser storage                                                                                    | `seedActiveTeamPreference`               |
| (root)      | `gates.ts` holds MSW responses; `pending-writes.ts` drives a store's pending write until retries are exhausted | `deferred`, `exhaustPendingWriteRetries` |

`test/setup/` wires Vitest and no test imports it. `test/integration/support/` needs the database driver, so only integration tests import it.

Place shared Node script test code under `scripts/__tests__/support/` and use relative imports.

Set both the database name and `appName` for each integration file’s connection. Set server-wide failpoints only through `withFailPoint` from `test/integration/support/failpoint.ts`, which scopes them to that `appName`.

A helper starts inside the test file that needs it. When a second test file needs the same one, move it into the matching test support directory and keep a single implementation. Check that directory before writing any helper.

---

## Mock Boundaries

### Setup Files

Vitest setup files live under `test/setup/`; only `vitest.config.ts` stays at the repository root.

Use the project’s setup files listed in `vitest.config.ts`. Keep the real database driver in integration tests.

**Rule:** A mock belongs in a setup file when _every_ test in that project needs it to run at all. Browser API stubs and database connection setup qualify. Business-logic fakes do not.

### Inline Mocks (per test or per file)

**Rule:** If the mock's return value changes between tests, keep it inline. Do not reach into setup files to configure per-test behavior — it makes tests order-dependent and hard to read.

---

## Story Coverage Requirements

| Layer                                | Story required                    | Story location          |
| ------------------------------------ | --------------------------------- | ----------------------- |
| `ui/`                                | **Yes** — every component         | `src/stories/ui/`       |
| `custom/`                            | **Yes** — cross-domain composites | `src/stories/custom/`   |
| `{domain}/` (e.g., `team/`, `user/`) | Optional — layout-sensitive only  | `src/stories/{domain}/` |

Add required stories before the PR is merged.
