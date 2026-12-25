import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import test, { type TestContext } from "node:test";
import {
  fixture,
  run,
  updateApi,
  outputsOf,
  type Fixture,
  type FixtureOptions,
} from "./support/release-controls-fixture.ts";

const SMOKE_TESTS = [
  ["oauth", "@smoke oauth configuration"],
  ["chromium", "@smoke session is valid"],
  ["chromium", "@smoke test team read-only page"],
  ["webkit", "@smoke session is valid"],
  ["webkit", "@smoke test team read-only page"],
];

function smokeResults(statuses: Record<string, string> = {}) {
  return SMOKE_TESTS.map(([project, title]) => ({
    project,
    title,
    status: statuses[`${project} ${title}`] ?? "expected",
  }));
}

const SESSION = "@smoke session is valid";

const TEAM = "@smoke test team read-only page";

const REQUIRED_ENVS = [
  "AUTH_GOOGLE_ID",
  "AUTH_GOOGLE_SECRET",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
];

const productionEnvs = (updatedAt: Record<string, number> = {}) =>
  REQUIRED_ENVS.map((key) => ({
    key,
    target: ["production"],
    updatedAt: updatedAt[key] ?? 500,
  }));

async function prepareSmokeRun(f: Fixture) {
  assert.equal(run(f, "stage").status, 0);
  await updateApi(f, {
    alias: "dpl_cand",
    envs: [
      ...productionEnvs(),
      { key: "MONGODB_URI", target: ["production"], updatedAt: 9e12 },
    ],
  });
  return {
    SMOKE_RESULTS: JSON.stringify(smokeResults()),
    SMOKE_BEFORE_DEPLOYMENT_ID: "dpl_cand",
    SMOKE_BEFORE_SHA: f.merge,
  };
}

async function classify(
  f: Fixture,
  env: Record<string, string | undefined>,
  overrides: Record<string, string | undefined> = {},
) {
  await writeFile(f.env.GITHUB_OUTPUT, "");
  const result = run(f, "classify-smoke", { ...env, ...overrides });
  assert.equal(result.status, 0, result.stderr);
  return outputsOf(f);
}

test("summarize-smoke flattens nested Playwright suites into compact results", async (t) => {
  const f = await fixture(t);
  const report = path.join(f.root, "report.json");
  await writeFile(
    report,
    JSON.stringify({
      suites: [
        {
          title: "a.e2e.ts",
          specs: [
            {
              title: SESSION,
              tests: [{ projectName: "webkit", status: "flaky" }],
            },
          ],
          suites: [
            {
              title: "nested",
              specs: [
                {
                  title: TEAM,
                  tests: [{ projectName: "chromium", status: "skipped" }],
                },
              ],
            },
          ],
        },
      ],
    }),
  );
  await writeFile(f.env.GITHUB_OUTPUT, "");
  const result = run(f, "summarize-smoke", { SMOKE_REPORT_FILE: report });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse((await outputsOf(f)).smoke_results!), [
    { project: "webkit", title: SESSION, status: "flaky" },
    { project: "chromium", title: TEAM, status: "skipped" },
  ]);
});

test("classify-smoke separates pass, infrastructure and regression and fails closed", async (t) => {
  const f = await fixture(t);
  const env = await prepareSmokeRun(f);
  const key = (project: string, title: string) => `${project} ${title}`;
  const cases = [
    ["pass", smokeResults()],
    ["pass", smokeResults({ [key("chromium", SESSION)]: "flaky" })],
    [
      "infrastructure",
      smokeResults({
        [key("chromium", SESSION)]: "unexpected",
        [key("chromium", TEAM)]: "skipped",
      }),
    ],
    [
      "infrastructure",
      smokeResults({
        [key("chromium", SESSION)]: "unexpected",
        [key("chromium", TEAM)]: "skipped",
        [key("webkit", SESSION)]: "unexpected",
        [key("webkit", TEAM)]: "skipped",
      }),
    ],
    [
      "regression",
      smokeResults({
        [key("oauth", "@smoke oauth configuration")]: "unexpected",
      }),
    ],
    ["regression", smokeResults({ [key("webkit", TEAM)]: "unexpected" })],
    [
      "regression",
      smokeResults({
        [key("chromium", SESSION)]: "unexpected",
        [key("chromium", TEAM)]: "unexpected",
      }),
    ],
    [
      "regression",
      smokeResults({
        [key("chromium", SESSION)]: "unexpected",
        [key("webkit", TEAM)]: "skipped",
      }),
    ],
    [
      "regression",
      smokeResults({ [key("oauth", "@smoke oauth configuration")]: "skipped" }),
    ],
    ["regression", smokeResults().slice(1)],
    ["infrastructure", []],
  ];
  for (const [outcome, results] of cases) {
    const outputs = await classify(f, env, {
      SMOKE_RESULTS: JSON.stringify(results),
    });
    assert.equal(outputs.outcome, outcome, JSON.stringify(results));
    assert.equal(outputs.auto_accept, String(outcome === "pass"));
  }
});

test("classify-smoke treats a before or after alias that is not the candidate as regression", async (t) => {
  const f = await fixture(t);
  const env = await prepareSmokeRun(f);
  for (const override of [
    { SMOKE_BEFORE_DEPLOYMENT_ID: "dpl_base" },
    { SMOKE_BEFORE_SHA: f.deployed },
  ]) {
    assert.equal((await classify(f, env, override)).outcome, "regression");
  }
  await updateApi(f, { alias: "dpl_base" });
  const outputs = await classify(f, env);
  assert.equal(outputs.outcome, "regression");
  assert.equal(outputs.auto_accept, "false");
});

const SIGN_IN = "export const signIn = (email: string) => email;\n";

const authOf = async (t: TestContext, options: FixtureOptions) => {
  const f = await fixture(t, options);
  return (await classify(f, await prepareSmokeRun(f))).auth;
};

test("a type-only auth edit does not open the manual gate", async (t) => {
  const auth = {
    released: `type Unused = { id: string };\n${SIGN_IN}`,
    next: SIGN_IN,
  };
  assert.equal(await authOf(t, { auth }), "unchanged");
});

test("an auth behaviour edit opens the manual gate", async (t) => {
  const auth = { released: SIGN_IN, next: SIGN_IN.replace("> email", "> ''") };
  assert.equal(await authOf(t, { auth }), "changed");
});

test("an auth file whose types cannot be stripped opens the manual gate", async (t) => {
  const released =
    "export class Guard { constructor(private id: string) {} }\n";
  const auth = { released, next: `type Unused = string;\n${released}` };
  assert.equal(await authOf(t, { auth }), "changed");
});

test("auth is compared with the last release tag, not the live version", async (t) => {
  const next = SIGN_IN.replace("> email", "> ''");
  const auth = { released: SIGN_IN, live: next, next };
  assert.equal(await authOf(t, { auth }), "changed");
});

test("classify-smoke judges added auth files, better-auth version, env and query failures", async (t) => {
  const unchanged = await fixture(t);
  const env = await prepareSmokeRun(unchanged);
  let outputs = await classify(unchanged, env);
  assert.deepEqual([outputs.auth, outputs.auto_accept], ["unchanged", "true"]);

  const updatedAt = Date.now() + 60_000;
  const envs = productionEnvs({ AUTH_GOOGLE_ID: updatedAt });
  await updateApi(unchanged, { envs });
  outputs = await classify(unchanged, env);
  assert.deepEqual([outputs.auth, outputs.auto_accept], ["changed", "false"]);
  await updateApi(unchanged, { envs, envStatus: 500 });
  assert.equal((await classify(unchanged, env)).auth, "unknown");

  for (const [changedFile, auth] of [
    ["src/lib/auth.ts", "changed"],
    ["src/infrastructure/services/auth/é.ts", "changed"],
    ["src/proxy.ts", "changed"],
    ["src/lib/auth-hook.ts", "changed"],
    ["src/lib/features/auth/routes.ts", "changed"],
    ["src/infrastructure/db/schema.ts", "unchanged"],
  ]) {
    assert.equal(await authOf(t, { changedFile }), auth, changedFile);
  }
  assert.equal(await authOf(t, { releaseAuthVersion: "1.8.0" }), "changed");
  assert.equal(await authOf(t, { releaseAdapterVersion: "1.8.0" }), "changed");
});

test("a required authentication variable missing from production opens the manual gate", async (t) => {
  const f = await fixture(t);
  const env = await prepareSmokeRun(f);
  for (const key of REQUIRED_ENVS) {
    const others = productionEnvs().filter((entry) => entry.key !== key);
    for (const envs of [
      others,
      [...others, { key, target: ["preview"], updatedAt: 500 }],
    ]) {
      await updateApi(f, { envs });
      assert.equal((await classify(f, env)).auth, "changed", key);
    }
  }
  await updateApi(f, { envs: productionEnvs() });
  assert.equal((await classify(f, env)).auth, "unchanged");
});

test("a rerun classifies only the smoke result that belongs to the staged candidate's attempt", async (t) => {
  const f = await fixture(t);
  const env = await prepareSmokeRun(f);
  const verdict = path.join(f.root, "verdict.json");
  const rerun = {
    ...env,
    GITHUB_RUN_ATTEMPT: "2",
    PRIOR_VERDICT_FILE: verdict,
  };
  const outputs = await classify(f, rerun, { SMOKE_RUN_ATTEMPT: "1" });
  assert.equal(outputs.outcome, "pass");
  for (const override of [
    { SMOKE_RUN_ATTEMPT: "2" },
    { SMOKE_RUN_ATTEMPT: "" },
    { SMOKE_RUN_ATTEMPT: "1", GITHUB_RUN_ID: "10" },
  ]) {
    const result = run(f, "classify-smoke", { ...rerun, ...override });
    assert.match(result.stderr, /different workflow run or attempt/);
  }
  await writeFile(verdict, "{}");
  const again = run(f, "classify-smoke", {
    ...rerun,
    SMOKE_RUN_ATTEMPT: "1",
  });
  assert.match(again.stderr, /already classified/);
  await classify(f, env, { PRIOR_VERDICT_FILE: verdict });
});
