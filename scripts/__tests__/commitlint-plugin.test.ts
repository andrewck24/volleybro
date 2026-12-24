import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

import plugin from "../commitlint/plugin.ts";

function result([ok, message]: [true] | [false, string]) {
  return ok ? { ok } : { ok, message };
}

const evaluateRefsTrailer = (raw: string) =>
  result(plugin.rules["refs-trailer"]({ raw }));

const evaluateAiAttribution = (raw: string) =>
  result(plugin.rules["no-ai-attribution"]({ raw }));

const evaluateFooterLookalike = (raw: string) =>
  result(plugin.rules["footer-lookalike"]({ raw }));

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

function runCommitlint(
  message: string,
  envOverrides: NodeJS.ProcessEnv = {},
  args: string[] = [],
) {
  try {
    execFileSync(
      process.execPath,
      ["node_modules/@commitlint/cli/cli.js", ...args],
      {
        cwd: repoRoot,
        input: message,
        env: {
          ...process.env,
          CI: "",
          ...envOverrides,
        },
      },
    );
    return { ok: true } as const;
  } catch (error) {
    return {
      ok: false,
      output: (error as { stdout?: Buffer }).stdout?.toString() ?? "",
    } as const;
  }
}

const ISSUE = "Refs: #323";

test("a slice commit without Refs is rejected", () => {
  const verdict = evaluateRefsTrailer(
    "feat(x): subject\n\nbody.\n\nImplements: S01",
  );
  assert.equal(verdict.ok, false);
  assert.match(verdict.message, /needs a "Refs: #<N>" trailer/);
});

test("a Refs value that is not an issue number is rejected", () => {
  const verdict = evaluateRefsTrailer(
    "feat(x): subject\n\nbody.\n\nRefs: ATE-323",
  );
  assert.equal(verdict.ok, false);
  assert.match(verdict.message, /carries "Refs: ATE-323"/);
});

test("a malformed Refs after a valid one is rejected", () => {
  const verdict = evaluateRefsTrailer(
    `feat(x): subject\n\nbody.\n\n${ISSUE}\nRefs: ATE-323`,
  );
  assert.equal(verdict.ok, false);
});

test("valid trailers and commits without an issue pass", () => {
  for (const trailers of [
    "",
    ISSUE,
    "Refs:#323",
    "Refs: andrewck24/hq#73",
    `Implements: S01\n${ISSUE}`,
    `Signed-off-by: A <a@b.com>\n${ISSUE}`,
  ]) {
    assert.deepEqual(
      evaluateRefsTrailer(`feat(x): subject\n\nbody.\n\n${trailers}`),
      { ok: true },
      trailers,
    );
  }
});

test("commitlint applies the trailer rule", () => {
  const verdict = runCommitlint(
    "feat(x): subject\n\nbody.\n\nImplements: S01\n",
  );
  assert.equal(verdict.ok, false);
  assert.match(verdict.output, /refs-trailer/);
});

test("a Co-Authored-By trailer naming an AI assistant is rejected, case-insensitively", () => {
  const message =
    "feat(x): subject\n\nbody.\n\nco-authored-by: Claude <noreply@anthropic.com>";
  assert.equal(evaluateAiAttribution(message).ok, false);
});

test("a Co-Authored-By trailer naming a human passes", () => {
  const message =
    "feat(x): subject\n\nbody.\n\nCo-Authored-By: Jane Doe <jane@example.com>";
  assert.deepEqual(evaluateAiAttribution(message), { ok: true });
});

test("a Generated-by trailer naming an AI assistant is rejected", () => {
  const message = "feat(x): subject\n\nbody.\n\nGenerated-by: Claude Code";
  assert.equal(evaluateAiAttribution(message).ok, false);
});

test("a Generated-by trailer naming another AI assistant is rejected", () => {
  const message = "feat(x): subject\n\nbody.\n\nGenerated-by: GitHub Copilot";
  assert.equal(evaluateAiAttribution(message).ok, false);
});

test("an ordinary trailer whose value doesn't name an assistant passes", () => {
  const message = "feat(x): subject\n\nbody.\n\nRefs: VLB-1";
  assert.deepEqual(evaluateAiAttribution(message), { ok: true });
});

test("a 'Generated with/by' line naming an AI assistant is rejected", () => {
  const message = "feat(x): subject\n\nbody.\n\nGenerated with Claude Code.";
  assert.equal(evaluateAiAttribution(message).ok, false);
});

test("plain prose mentioning none of the AI names passes", () => {
  const message =
    "feat(x): subject\n\nbody explaining why, no attribution here.";
  assert.deepEqual(evaluateAiAttribution(message), { ok: true });
});

test("a retired-tool scope is rejected by scope-enum, case-insensitively", () => {
  const message = "feat(x): subject\n\nbody.\n\nRefs: #323";
  for (const scope of ["spectra", "Spectra"]) {
    const verdict = runCommitlint(message.replace("feat(x)", `feat(${scope})`));
    assert.equal(verdict.ok, false, `expected "${scope}" to be rejected`);
    assert.match(verdict.output, /scope-case|scope-enum/);
  }
});

test("a default revert message is rejected, not ignored", () => {
  const verdict = runCommitlint(
    'Revert "feat(x): subject"\n\nThis reverts commit abc123.\n',
  );
  assert.equal(verdict.ok, false);
  assert.match(verdict.output, /type-empty/);
});

test("a conventional revert with body and trailer is accepted", () => {
  const verdict = runCommitlint(
    "revert: subject\n\nbody explaining why this is reverted.\n\nRefs: #323\n",
  );
  assert.deepEqual(verdict, { ok: true });
});

test("a merge commit is still ignored", () => {
  const verdict = runCommitlint("Merge pull request #1 from x/y\n");
  assert.deepEqual(verdict, { ok: true });
});

test("fixup! is ignored locally but rejected in CI", () => {
  const message = "fixup! feat(x): subject\n";
  assert.deepEqual(runCommitlint(message), {
    ok: true,
  });
  assert.equal(runCommitlint(message, { CI: "true" }).ok, false);
});

test("a -v style message with 'generated by Claude' only in the diff passes", () => {
  const message = [
    "feat(x): subject",
    "",
    "body explaining why.",
    "",
    "Refs: #323",
    "# ------------------------ >8 ------------------------",
    "diff --git a/foo.js b/foo.js",
    "-// generated by Claude",
    "+// something else",
    "",
  ].join("\n");
  assert.deepEqual(runCommitlint(message), {
    ok: true,
  });
});

test("a reference trailer containing an assistant's name is not attribution", () => {
  const message = "feat(x): subject\n\nbody.\n\nReference: claude-md-bridge";
  assert.deepEqual(evaluateAiAttribution(message), { ok: true });
});

test("prose quoting a 'Generated with' line mid-sentence passes", () => {
  const message =
    'feat(x): subject\n\nThe hook rejects a line such as "Generated with Claude Code" in a message.';
  assert.deepEqual(evaluateAiAttribution(message), { ok: true });
});

test("an emoji-prefixed 'Generated with' line is rejected", () => {
  const message =
    "feat(x): subject\n\nbody.\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)";
  assert.equal(evaluateAiAttribution(message).ok, false);
});

test("a body line starting with a Word: token is named, since the parser ends the body there", () => {
  const message =
    "docs(x): subject\n\nStandards: the helper goes and the\ncomment goes too.\n\nRefs: #1";
  const verdict = evaluateFooterLookalike(message);
  assert.equal(verdict.ok, false);
  assert.match(verdict.message, /"Standards: the helper goes and the"/);
});

test("a Word: line after the body has started is left to commitlint", () => {
  const message =
    "docs(x): subject\n\nWhat changed.\n\nVerification: pnpm test:workflow.\n\nRefs: #1";
  assert.deepEqual(evaluateFooterLookalike(message), { ok: true });
});

test("the trailer paragraph, URLs and prose colons pass", () => {
  const message =
    "docs(x): subject\n\nSee https://example.com and note this: a colon mid-line.\n\nRefs: #1\nImplements: S01";
  assert.deepEqual(evaluateFooterLookalike(message), { ok: true });
});

test("commitlint names the look-alike line instead of reporting an empty body", () => {
  const result = runCommitlint(
    "docs(x): subject\n\nStandards: the helper goes.\n\nMore body.\n",
  );
  assert.equal(result.ok, false);
  assert.match(result.output, /footer-lookalike/);
});

test("a message of only a subject and trailers is left to body-empty", () => {
  const message = "docs(x): subject\n\nRefs: #1";
  assert.deepEqual(evaluateFooterLookalike(message), { ok: true });
});

const TITLE_CONFIG = ["--config", "commitlint.title.config.js"];

test("a pull request title longer than a commit subject's limit passes", () => {
  const title =
    "chore(deps): bump chromaui/action from 18.15.0 to 18.15.1 in the minor-patch group across 1 directory";
  assert.ok(title.length > 100);
  const result = runCommitlint(title, {}, TITLE_CONFIG);
  assert.equal(result.ok, true, result.output);
});

test("a pull request title with an unknown type still fails", () => {
  const result = runCommitlint(
    "bump(deps): update chromaui/action",
    {},
    TITLE_CONFIG,
  );
  assert.equal(result.ok, false);
  assert.match(result.output, /type-enum/);
});
