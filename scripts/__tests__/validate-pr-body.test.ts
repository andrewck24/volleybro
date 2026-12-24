import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { validatePrBody } from "../validate-pr-body.ts";

const mergedPullRequests = JSON.parse(
  readFileSync(new URL("./fixtures/pr-bodies.json", import.meta.url), "utf8"),
);
const SUMMARY_ERROR = "End the PR description with a ## 摘要 section.";
const COMMIT_ERROR =
  "Name the reviewed commit in the PR description: a short or full hash of a commit in this pull request.";
const COMMIT = "0123abc456def7890123abc456def7890123abcd";
const BASE = "fedcba9876543210fedcba9876543210fedcba98";
const commits = ["1111111111111111111111111111111111111111", COMMIT];
const reviewed = (body: string) => `Reviewed at ${COMMIT}.\n\n${body}`;

for (const fixture of mergedPullRequests) {
  const { number, body, headRef } = fixture;
  if (number === 765) {
    test("PR #765 has the summary but omitted its Fast path marker", () => {
      assert.equal(
        validatePrBody({
          body: reviewed(body),
          headRef: "fix/sets-page",
          commits,
        }),
        undefined,
      );
      assert.equal(
        validatePrBody({ body, headRef }),
        'Mention "Fast path" in the PR description.',
      );
      assert.equal(
        validatePrBody({ body: `Fast path.\n\n${body}`, headRef }),
        undefined,
      );
    });
  } else {
    test(`accepts the merged body from PR #${number}`, () => {
      assert.equal(
        validatePrBody({ body: reviewed(body), headRef, commits }),
        undefined,
      );
    });
  }
}

test("preserves the empty-body error for whitespace-only descriptions", () => {
  assert.equal(
    validatePrBody({ body: " \n\t ", headRef: "fix/example" }),
    "Enter a PR description or release notes.",
  );
});

test("requires a real Markdown summary heading", () => {
  const body = "A PR description\n\n```md\n## 摘要\n```";
  assert.equal(validatePrBody({ body, headRef: "fix/example" }), SUMMARY_ERROR);
});

test("rejects an h2 section after the summary", () => {
  const body = "## 摘要\n\n修正說明。\n\n## Evidence\n\nVerification.";
  assert.equal(validatePrBody({ body, headRef: "fix/example" }), SUMMARY_ERROR);
});

test("accepts a subsection within the final summary", () => {
  const body = reviewed("## 摘要\n\n修正說明。\n\n### 驗證\n\n測試通過。");
  assert.equal(
    validatePrBody({ body, headRef: "fix/example", commits }),
    undefined,
  );
});

test("exempts Dependabot-authored descriptions from the summary rule", () => {
  const pr = {
    body: "Bumps the minor-patch group.",
    headRef: "dependabot/npm_and_yarn/minor-patch",
  };
  assert.equal(
    validatePrBody({ ...pr, authorLogin: "dependabot[bot]" }),
    undefined,
  );
  assert.equal(
    validatePrBody({ ...pr, authorLogin: "contributor" }),
    SUMMARY_ERROR,
  );
});

const change = (line: string) => ({
  body: `${line}\n\n## 摘要\n\n修正說明。`,
  headRef: "feat/example",
  commits,
});

for (const [name, line] of Object.entries({
  "a full hash": `Standards and Spec pass at ${COMMIT}.`,
  "a short hash": `Standards and Spec pass at \`${COMMIT.slice(0, 7)}\`.`,
  "an upper-case hash": `Reviewed ${COMMIT.slice(0, 9).toUpperCase()}.`,
  "a commit beside the base hash": `Base ${BASE}, reviewed ${COMMIT}.`,
})) {
  test(`accepts a Change description naming ${name}`, () => {
    assert.equal(validatePrBody(change(line)), undefined);
  });
}

for (const [name, line] of Object.entries({
  "no hash": "Standards and Spec pass.",
  "only a hash outside the pull request": `Base ${BASE}.`,
  "a hash shorter than seven characters": `At ${COMMIT.slice(0, 6)}.`,
  "a commit prefix with a wrong ending": `At ${COMMIT.slice(0, 12)}ffff.`,
})) {
  test(`rejects a Change description naming ${name}`, () => {
    assert.equal(validatePrBody(change(line)), COMMIT_ERROR);
  });
}

test("rejects a Change description when the commit list is missing", () => {
  const { body, headRef } = change(`Reviewed ${COMMIT}.`);
  assert.equal(validatePrBody({ body, headRef }), COMMIT_ERROR);
});

for (const [name, exempt] of Object.entries({
  "Fast path": { headRef: "fast/example" },
  release: { headRef: "changeset-release/main" },
  Dependabot: {
    headRef: "dependabot/example",
    authorLogin: "dependabot[bot]",
  },
})) {
  test(`asks no reviewed commit of a ${name} pull request`, () => {
    assert.equal(
      validatePrBody({ ...change("Fast path."), ...exempt }),
      undefined,
    );
  });
}
