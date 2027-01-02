# Testing Strategy

## Test Tiers

Choose a tier by the dependencies the test actually touches, and use its file suffix and location.

| Tier        | What it touches                                                                             | File                                                                         | Runs with                                               |
| ----------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------- |
| Unit        | One process, no I/O, however many real collaborators                                        | `*.test.ts(x)` beside the code in `src/`                                     | `pnpm test` (Vitest `backend` and `frontend` projects)  |
| Integration | At least one real out-of-process dependency, the database here, and proving it is the point | `*.itest.ts` under `test/integration/api/` or `persistence/`                 | `pnpm test:integration` (Vitest `integration` project)  |
| End-to-end  | A real client, the web app in a browser or a mobile app, against a running backend          | `*.e2e.ts` under `test/e2e/` (deployed) or `test/signed-in/` (on the runner) | `pnpm test:smoke` or `pnpm test:signed-in` (Playwright) |

A flow across several components that needs no real backend is a unit test, in its own file named after the behavior.

End-to-end tests cover critical paths only, and direct HTTP against a deployed backend counts as end-to-end. Outside the production smoke suite, a browser test is for a fault that can appear only where the page, the session, the API and the database meet.

Tag `@smoke` only on the production smoke subset, which stays read-only and uses its shared team and existing real session ([contract](release-contract.md#post-promotion-acceptance)).

Tests of `scripts/` live in `scripts/__tests__/` and run with `pnpm test:workflow`, also when they need a database; `test/integration/` holds only tests of the app.

---

## Test Value

Each contract has one owner test, at the tier this document assigns. A test must be able to fail: for every new or changed test, break the rule it protects and see it fail once.

A gap the [test audit](../.agents/skills/pre-pr-review/SKILL.md#test-audit) proves is blocking when the broken rule would store data wrong, lose it, or leave it unreadable; let someone read or change data they have no permission for; show a wrong score, winner, lineup or statistic; or keep a user from completing an action. Every other gap is non-blocking, for example an icon, a wording, a value nothing displays yet, or a rule that a second check also enforces.

Do not assert on implementation call order outside controller tests.

---

## Unit Tests

### What a unit test may replace

A unit test replaces only what is out of process (the network and the database) and framework runtime its environment cannot run, such as the Next router under jsdom. Everything else stays real.

| Layer                                     | School    | What to replace                                   | What stays real                              |
| ----------------------------------------- | --------- | ------------------------------------------------- | -------------------------------------------- |
| Entity (`src/entities/`)                  | Classical | Nothing                                           | Everything                                   |
| Shared (`src/shared/`)                    | Classical | Nothing                                           | Everything                                   |
| UseCase (`src/applications/`)             | Classical | Repository and service ports                      | Entity logic, use-case orchestration         |
| Infrastructure (`src/infrastructure/`)    | Classical | Nothing: mapping and error translation are pure   | Mapping between documents and entities       |
| Controller (`src/interface/controllers/`) | London    | Use cases                                         | Controller orchestration                     |
| API route (`src/app/api/`)                | Classical | Controllers, the database connection, the session | Request parsing, validation, error responses |
| Component and hook (`src/components/`)    | Classical | HTTP, intercepted with MSW; `next/navigation`     | Child components, hooks, the Redux store     |

**Classical**, the default, asserts on the output or resulting state. **London** asserts that the code called the right collaborator with the right arguments; only controllers use it, while they merely forward to a use case. Use real use cases once controllers own request parsing and mapping.

Name in the test file any jsdom limitation that forces a mock of the repository's own code.

### Answering HTTP with MSW

Register each test’s handlers with `server.use` from `@test/support/msw/server` and handle every request the test makes.

- MSW ignores the query string when matching; assert it in the handler through `new URL(request.url).searchParams`.
- To hold a request in flight, await `deferred()` from `@test/support/gates` in the handler and call its `release` from the test; `delay("infinite")` never answers.
- Wrap a test that renders a real SWR hook in `SwrIsolation` from `@test/support/react/swr-isolation`, so one test's cached response never answers another.
- Under `vi.useFakeTimers()` an MSW response takes real event-loop turns, so wait for the timer the code schedules (`vi.waitFor` on `vi.getTimerCount()`) before advancing it.

### API routes

Each API route whose handler the repository writes has exactly one unit test file, `__tests__/route.test.ts` beside its `route.ts`, holding every unit case for that route. Request-schema rejections belong there: asserting the 400 `VALIDATION` response and an uncalled controller also shows nothing was written. A route whose handler a library generates whole, such as the Better Auth catch-all, has no unit test.

Mock the controller module, `@/infrastructure/db/mongoose/connect-to-mongodb`, and `@/infrastructure/auth/auth` for routes behind `withAuth`, and `@/infrastructure/auth/services` for routes that authorize the caller themselves; build requests with `routeRequest` from `@test/support/http/route-request`. After `vi.resetModules()`, import error classes again alongside the route, or `instanceof` in the error handler will not recognize them.

---

## Integration Tests

Replace the auth services with `useFakeAuth` from `test/integration/support/auth.ts`.

The directory says what a test proves:

- **`test/integration/api/`** — assertions that depend on a real database read or write reached through a route. Arrange and read data only through routes and repository interfaces, never through the driver, a Mongoose schema, or a helper that writes through them. A route test whose assertion does not depend on the database is a route unit test instead.
- **`test/integration/persistence/`** — database behavior itself, including repository queries and writes (never against a stubbed driver), entering at a repository or use case. These tests may use the driver directly.
- **`test/integration/support/`** — helpers, with no tier suffix.

Use a unique name for any collection no model owns: only model collections are emptied between tests. A connection a test opens itself sets both the database name and `appName`. Set server-wide failpoints only through `withFailPoint` from `test/integration/support/failpoint.ts`, which scopes them to that `appName`.

---

## Signed-in Browser Test

`test/signed-in/` writes to a database that each run creates and deletes. When its CI job takes longer than 3 minutes, split it: the one or two most critical flows stay on every pull request, and the rest run only on the release pull request. A failed run leaves a trace and the server log in `test-results/signed-in/`.

---

## Components and Stories

Vitest with React Testing Library proves behavior:

- Test user interactions, conditional rendering, and accessibility (`jest-axe`)
- Assert on visible output and DOM state, never on CSS classes or computed styles
- Query by role or text first; reach for a kebab-case `data-testid` only for a structural element with no accessible role, and add it when the component or its skeleton is created

Storybook is for visual review, not interaction testing:

| Layer                               | Story required                    | Story location          |
| ----------------------------------- | --------------------------------- | ----------------------- |
| `ui/`                               | **Yes** — every component         | `src/stories/ui/`       |
| `custom/`                           | **Yes** — cross-domain composites | `src/stories/custom/`   |
| `{domain}/` (e.g. `team/`, `user/`) | Optional — layout-sensitive only  | `src/stories/{domain}/` |

- Add required stories before the pull request is merged
- A story renders the real component; it never retypes a component's copy or structure
- A story under a domain folder guards a layout risk Vitest cannot verify, and its name states the width or state it guards
- Set `globals.viewport` only when a story requires a fixed width, because it locks the viewport toolbar
- Stories have no `play()` functions, and `fn()` from `storybook/test` only spies on actions for the Actions panel
- CI does not build Storybook, and the deployed one rebuilds only for the inputs in [`scripts/build-inputs.ts`](../scripts/build-inputs.ts), so a change elsewhere (such as `src/lib/`) that breaks its build surfaces late

---

## Test Support Code

Place shared test code under `test/support/`, import it as `@test/support/...`, and group helpers by what they do; `gates.ts` (`deferred`) and `pending-writes.ts` (`exhaustPendingWriteRetries`) sit at its root.

| Directory   | Holds                                                   |
| ----------- | ------------------------------------------------------- |
| `fixtures/` | Builders that return domain data, `createX(overrides?)` |
| `doubles/`  | Mock repositories and services for use-case tests       |
| `msw/`      | The MSW server and handlers for this application's API  |
| `react/`    | Render wrappers and providers                           |
| `http/`     | Request builders for route tests                        |
| `dom/`      | Walkers over rendered output                            |
| `storage/`  | Seeders for browser storage                             |

A helper starts inside the test file that needs it. When a second test file needs the same one, move it into the matching test support directory and keep a single implementation. Check that directory before writing any helper.

`test/setup/` wires Vitest and no test imports it. `test/integration/support/` needs the database driver, so only tests that use a database import it, including script tests. `test/signed-in/support/` holds the helpers of the signed-in browser test. Shared Node script test code goes under `scripts/__tests__/support/`, imported by relative path.

A mock belongs in a setup file only when _every_ test in that project needs it to run at all, such as browser API stubs and database connection setup, never business-logic fakes. A mock whose return value changes between tests stays inline in the test file.
