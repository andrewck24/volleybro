import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import {
  checkChangeScope,
  checkDecisionImmutability,
  checkDecisionRecordLength,
  checkRemovedIdentifiers,
  checkWorkflow,
} from "../check-workflow.ts";

const execFileAsync = promisify(execFile);
const roots: string[] = [];
type FixtureFiles = Record<string, string | null>;
type FixtureSeed = (root: string) => Promise<void>;
const CHECK_WORKFLOW_SCRIPT = fileURLToPath(
  new URL("../check-workflow.ts", import.meta.url),
);

after(async () => {
  await Promise.all(
    roots.map((root) => rm(root, { recursive: true, force: true })),
  );
});

const validWorkflow = `---
delivery:
  version: 1
  capabilities:
    sdd:
      adapter: repository-workflow
    change_comprehension:
      adapter: blueprint
    release_planning:
      adapter: github
      mode: milestone
    versioning:
      adapter: changesets
    workpad:
      adapter: github-comment
    scm:
      adapter: github
    review:
      adapter: github-pr
    validation:
      adapter: repository-commands
    archive:
      adapter: repository-workflow
---

# Delivery contract
`;

const REPOSITORY_FILES = {
  "WORKFLOW.md": validWorkflow,
  "CLAUDE.md": "@AGENTS.md\n",
  "AGENTS.md":
    "Read [WORKFLOW.md](WORKFLOW.md) and docs/agents/skill-adapters.md.\n",
  "docs/agents/skill-adapters.md":
    "| Skill | Adapters |\n| --- | --- |\n| `to-spec` | `docs/agents/issue-tracker.md` |\n",
  "docs/agents/issue-tracker.md": "# Issue tracker adapter\n",
  "docs/agents/domain.md": "# Domain documentation adapter\n",
  "docs/agents/blueprint.md": "# Blueprint adapter\n",
  "docs/agents/artifact-lifecycle.md": "# Artifact lifecycle adapter\n",
  "CONTRIBUTING.md": "Read WORKFLOW.md before delivery work.\n",
  ".gitignore": ".agents/settings.local.*\n",
  "skills-lock.json": JSON.stringify({
    version: 1,
    skills: { "to-spec": {} },
  }),
  ".agents/skills/to-spec/SKILL.md": "# To spec\n",
};

async function writeFiles(root: string, files: FixtureFiles) {
  for (const [relativePath, content] of Object.entries(files)) {
    if (content === null) continue;
    const filePath = path.join(root, relativePath);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, content, "utf8");
  }
}

async function makeRepository(overrides: FixtureFiles = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), "workflow-check-"));
  roots.push(root);
  await writeFiles(root, { ...REPOSITORY_FILES, ...overrides });
  const bridge = path.join(root, ".claude/skills/to-spec");
  await mkdir(path.dirname(bridge), { recursive: true });
  await symlink("../../.agents/skills/to-spec", bridge);
  return root;
}

async function messages(overrides?: FixtureFiles) {
  return checkWorkflow(await makeRepository(overrides));
}

test("accepts the resolved VolleyBro delivery profile", async () => {
  assert.deepEqual(await messages(), []);
});

test("reports a missing canonical contract", async () => {
  assert.match(
    (await messages({ "WORKFLOW.md": null })).join("\n"),
    /WORKFLOW\.md \[required-file\]: file is missing/,
  );
});

test("reports a required file whose path is a dangling symlink", async () => {
  const root = await makeRepository();
  const workflowPath = path.join(root, "WORKFLOW.md");
  await rm(workflowPath);
  await symlink("missing-workflow.md", workflowPath);

  assert.match(
    (await checkWorkflow(root)).join("\n"),
    /WORKFLOW\.md \[required-file\]: file is missing/,
  );
});

test("reports a delivery adapter other than the required one", async () => {
  const workflow = validWorkflow.replace(
    "adapter: repository-workflow",
    "adapter: unknown-sdd",
  );
  assert.match(
    (await messages({ "WORKFLOW.md": workflow })).join("\n"),
    /sdd.*unknown-sdd/i,
  );
});

test("reads inline comments and flow mappings in the delivery profile", async () => {
  const workflow = validWorkflow
    .replace("version: 1", "version: 1 # delivery contract")
    .replace(
      "sdd:\n      adapter: repository-workflow",
      "sdd: { adapter: repository-workflow }",
    );
  assert.deepEqual(await messages({ "WORKFLOW.md": workflow }), []);
});

test("reports a front matter that is not valid YAML", async () => {
  const workflow = validWorkflow.replace("version: 1", "version: [1");
  const output = (await messages({ "WORKFLOW.md": workflow })).join("\n");
  assert.match(output, /WORKFLOW\.md \[delivery-profile\]/);
  assert.doesNotMatch(output, /must be 1/);
});

test("reports durable provider-text keys however YAML spells them", async () => {
  for (const spelling of [
    "audit: { prompt_log: keep }",
    'audit:\n  "prompt_log": keep',
    "audit:\n  - transcript: keep",
  ]) {
    const workflow = validWorkflow.replace("\n---\n", `\n${spelling}\n---\n`);
    assert.match(
      (await messages({ "WORKFLOW.md": workflow })).join("\n"),
      /WORKFLOW\.md \[ephemeral_text\]/,
      spelling,
    );
  }
});

test("reports a delivery profile without a version", async () => {
  const workflow = validWorkflow.replace("  version: 1\n", "");
  assert.match(
    (await messages({ "WORKFLOW.md": workflow })).join("\n"),
    /WORKFLOW\.md \[delivery-profile\]: delivery\.version is missing/,
  );
});

test("reports a delivery profile version other than 1", async () => {
  const workflow = validWorkflow.replace("version: 1", "version: 2");
  assert.match(
    (await messages({ "WORKFLOW.md": workflow })).join("\n"),
    /WORKFLOW\.md \[delivery-profile\]: delivery\.version must be 1; received 2/,
  );
});

test("reports a provider bridge without the canonical pointer", async () => {
  assert.match(
    (await messages({ "AGENTS.md": "Repository instructions.\n" })).join("\n"),
    /AGENTS\.md.*WORKFLOW\.md/i,
  );
});

test("reports non-import content in CLAUDE.md", async () => {
  assert.match(
    (
      await messages({ "CLAUDE.md": "Read [WORKFLOW.md](WORKFLOW.md).\n" })
    ).join("\n"),
    /CLAUDE\.md.*guidance-import/i,
  );
});

test("reports a missing CLAUDE.md guidance import", async () => {
  assert.match(
    (await messages({ "CLAUDE.md": null })).join("\n"),
    /CLAUDE\.md \[guidance-import\]: file is missing/,
  );
});

test("reports section-number references in AGENTS.md", async () => {
  for (const reference of ["§ 2", "Section 3"]) {
    assert.match(
      (
        await messages({
          "AGENTS.md": `Read [WORKFLOW.md](WORKFLOW.md). Follow ${reference}.\n`,
        })
      ).join("\n"),
      /AGENTS\.md \[section-reference\]/,
    );
  }
});

test("reports a missing repository adapter or skill adapter map", async () => {
  for (const adapter of [
    "docs/agents/artifact-lifecycle.md",
    "docs/agents/skill-adapters.md",
  ]) {
    assert.match(
      (await messages({ [adapter]: null })).join("\n"),
      new RegExp(`${adapter.replaceAll(".", "\\.")} \\[required-file\\]`),
      adapter,
    );
  }
});

test("reports a missing AGENTS.md", async () => {
  assert.match(
    (await messages({ "AGENTS.md": null })).join("\n"),
    /AGENTS\.md \[workflow-bridge\]: file is missing/,
  );
});

test("reports a duplicated lifecycle in a provider bridge", async () => {
  for (const heading of ["## Lifecycle", "### Apply"]) {
    assert.match(
      (
        await messages({
          "AGENTS.md": `Read [WORKFLOW.md](WORKFLOW.md).\n\n${heading}\n`,
        })
      ).join("\n"),
      /AGENTS\.md \[workflow-bridge\]: duplicated lifecycle/,
      heading,
    );
  }
});

test("reports when shared agent skills are ignored", async () => {
  assert.match(
    (await messages({ ".gitignore": ".agents/\n" })).join("\n"),
    /\.agents\/.*Git tracking/i,
  );
});

test("reports a missing or invalid skills lock", async () => {
  for (const [lock, diagnostic] of [
    [null, "file is missing"],
    ["{", "invalid JSON"],
  ] as const) {
    assert.match(
      (await messages({ "skills-lock.json": lock })).join("\n"),
      new RegExp(`skills-lock\\.json \\[shared-skills\\]: ${diagnostic}`),
      diagnostic,
    );
  }
});

test("reports a missing installed skill and its broken provider bridge", async () => {
  const root = await makeRepository();
  await rm(path.join(root, ".agents/skills/to-spec"), { recursive: true });
  const report = (await checkWorkflow(root)).join("\n");
  assert.match(
    report,
    /\.agents\/skills\/to-spec\/SKILL\.md \[shared-skills\]: installed skill target is missing/,
  );
  assert.match(
    report,
    /\.claude\/skills\/to-spec \[shared-skills\]: provider skill bridge is missing or broken/,
  );
});

test("reports a provider skill bridge that is not a symlink", async () => {
  const root = await makeRepository();
  const bridge = path.join(root, ".claude/skills/to-spec");
  await rm(bridge);
  await mkdir(bridge);
  assert.match(
    (await checkWorkflow(root)).join("\n"),
    /\.claude\/skills\/to-spec \[shared-skills\]: provider skill bridge must be a symlink/,
  );
});

test("reports a provider skill bridge that targets another directory", async () => {
  const root = await makeRepository();
  const bridge = path.join(root, ".claude/skills/to-spec");
  await rm(bridge);
  await symlink("../../.agents/skills", bridge);
  assert.match(
    (await checkWorkflow(root)).join("\n"),
    /\.claude\/skills\/to-spec \[shared-skills\]: symlink must target \.agents\/skills\/to-spec/,
  );
});

test("reports an installed skill without an adapter row", async () => {
  assert.match(
    (
      await messages({
        ".agents/skills/local-skill/SKILL.md": "# Local skill\n",
      })
    ).join("\n"),
    /\[skill-adapter\]: local-skill has no row/,
  );
});

test("reports an AGENTS.md that does not point to the skill adapter map", async () => {
  assert.match(
    (
      await messages({ "AGENTS.md": "Read [WORKFLOW.md](WORKFLOW.md).\n" })
    ).join("\n"),
    /AGENTS\.md \[skill-adapter\]: must point to/,
  );
});

test("reports an adapter row that names neither paths nor no adapter", async () => {
  const agents = REPOSITORY_FILES["docs/agents/skill-adapters.md"].replace(
    "`docs/agents/issue-tracker.md`",
    "issue tracker",
  );
  assert.match(
    (await messages({ "docs/agents/skill-adapters.md": agents })).join("\n"),
    /row to-spec must list adapter paths/,
  );
});

test("reports an adapter row naming a missing file or no installed skill", async () => {
  const agents = REPOSITORY_FILES["docs/agents/skill-adapters.md"].replace(
    "`docs/agents/issue-tracker.md`",
    "`docs/agents/missing.md`",
  );
  const diagnostics = (
    await messages({
      "docs/agents/skill-adapters.md": agents + "| `removed` | no adapter |\n",
    })
  ).join("\n");
  assert.match(diagnostics, /to-spec names docs\/agents\/missing\.md/);
  assert.match(diagnostics, /row removed names no installed skill/);
});

test("accepts each test tier in its own home", async () => {
  assert.deepEqual(
    await messages({
      "src/entities/game.test.ts": "",
      "test/integration/api/game-rally.itest.ts": "",
      "test/integration/persistence/transactions.itest.ts": "",
      "test/integration/support/seed.ts": "",
      "test/e2e/record-a-rally.e2e.ts": "",
    }),
    [],
  );
});

test("reports tests whose suffix does not match their directory", async () => {
  const report = (
    await messages({
      "test/integration/api/game-rally.test.ts": "",
      "test/integration/game-rally.itest.ts": "",
      "src/entities/game.itest.ts": "",
      "test/integration/api/record-a-rally.e2e.ts": "",
      "src/entities/game.spec.ts": "",
    })
  ).join("\n");
  assert.match(report, /api\/game-rally\.test\.ts \[test-tier\]/);
  assert.match(report, /integration\/game-rally\.itest\.ts \[test-tier\]/);
  assert.match(report, /src\/entities\/game\.itest\.ts \[test-tier\]/);
  assert.match(report, /api\/record-a-rally\.e2e\.ts \[test-tier\]/);
  assert.match(report, /game\.spec\.ts \[test-tier\]/);
});

test("reports malformed snippet props in Feature MDX", async () => {
  for (const [form, snippet] of [
    ["a bare string attribute", '<AnnotatedDiff\n  code="one" />'],
    ["a multi-line template literal", "<AnnotatedDiff code={`one\ntwo`} />"],
  ]) {
    assert.match(
      (
        await messages({
          "blueprint/content/features/demo/index.mdx": `---\ntitle: Demo\n---\n\n${snippet}\n`,
        })
      ).join("\n"),
      new RegExp(
        `features/demo/index\\.mdx \\[blueprint-snippet\\]: a snippet prop is ${form}`,
      ),
      form,
    );
  }
});

test("accepts escaped snippet props in Feature MDX", async () => {
  assert.deepEqual(
    await messages({
      "blueprint/content/features/demo/index.mdx":
        '---\ntitle: Demo\n---\n\n<AnnotatedDiff code={"one\\ntwo"} />\n',
    }),
    [],
  );
});

test("reports SVG text when its content starts on the next line", async () => {
  const report = (
    await messages({
      "blueprint/content/features/demo/index.mdx":
        "---\ntitle: Demo\n---\n\n<svg>\n  <text>\n    visible label\n  </text>\n</svg>\n",
    })
  ).join("\n");
  assert.match(report, /blueprint-svg-text.*same line/i);
});

test("accepts SVG text when visible content follows the opening tag", async () => {
  assert.deepEqual(
    await messages({
      "blueprint/content/features/demo/index.mdx":
        "---\ntitle: Demo\n---\n\n<svg><text>Visible label</text></svg>\n",
    }),
    [],
  );
});

test("does not inspect SVG examples in fenced code blocks", async () => {
  assert.deepEqual(
    await messages({
      "blueprint/content/features/demo/index.mdx":
        "---\ntitle: Demo\n---\n\n```svg\n<text>\nvisible label\n</text>\n```\n",
    }),
    [],
  );
});

async function initGitRepository(prefix: string, seed?: FixtureSeed) {
  const root = await mkdtemp(path.join(os.tmpdir(), `${prefix}-`));
  roots.push(root);
  const git = (args: string[]) => execFileAsync("git", args, { cwd: root });
  await git(["init", "-q", "-b", "main"]);
  await git(["config", "user.email", "test@example.com"]);
  await git(["config", "user.name", "Test"]);
  await writeFile(path.join(root, "README.md"), "init\n");
  await seed?.(root);
  await git(["add", "-A"]);
  await git(["commit", "-q", "-m", "init"]);
  return { root, git };
}

async function makeScopeRepository(
  fileCount: number,
  commitArgs: string[] = [],
) {
  const { root, git } = await initGitRepository("change-scope");
  await git(["checkout", "-q", "-b", "feat/scope-test"]);
  await mkdir(path.join(root, "src"), { recursive: true });
  for (let index = 0; index < fileCount; index += 1) {
    await writeFile(
      path.join(root, "src", `file${index}.ts`),
      `export const value${index} = ${index};\n`,
    );
  }
  await git(["add", "-A"]);
  await git(["commit", "-q", "-m", "add files", ...commitArgs]);
  return root;
}

async function initWorkflowRepository(prefix: string) {
  const { root, git } = await initGitRepository(prefix, async (directory) => {
    await writeFiles(directory, REPOSITORY_FILES);
    const bridge = path.join(directory, ".claude/skills/to-spec");
    await mkdir(path.dirname(bridge), { recursive: true });
    await symlink("../../.agents/skills/to-spec", bridge);
  });
  await git(["checkout", "-q", "-b", `feat/${prefix}`]);
  return { root, git };
}

async function addSourceFiles(
  root: string,
  git: Awaited<ReturnType<typeof initGitRepository>>["git"],
  count: number,
  message: string,
) {
  await mkdir(path.join(root, "src"), { recursive: true });
  for (let index = 0; index < count; index += 1) {
    await writeFile(path.join(root, "src", `file${index}.ts`), "export {};\n");
  }
  await git(["add", "-A"]);
  await git(["commit", "-q", "-m", message]);
}

test("checkChangeScope is silent outside a Git repository", async () => {
  assert.deepEqual(await checkChangeScope(await makeRepository()), []);
});

test("checkChangeScope accepts a Shard trailer", async () => {
  assert.deepEqual(
    await checkChangeScope(await makeScopeRepository(31, ["-m", "Shard: 2"])),
    [],
  );
});

test("checkChangeScope does not treat a Shard mention in prose as a trailer", async () => {
  const warnings = await checkChangeScope(
    await makeScopeRepository(31, [
      "-m",
      "This work mentions Shard: 2 in prose, not a trailer.",
    ]),
  );
  assert.equal(warnings.length, 1);
});

test("the workflow CLI exits non-zero and prints its diagnostics to stderr", async () => {
  const root = await makeRepository({ "CLAUDE.md": "Repository notes.\n" });
  await assert.rejects(
    execFileAsync("node", [CHECK_WORKFLOW_SCRIPT], { cwd: root }),
    (error: { code: number; stderr: string }) => {
      assert.equal(error.code, 1);
      assert.match(error.stderr, /- CLAUDE\.md \[guidance-import\]/);
      return true;
    },
  );
});

test("the workflow CLI keeps scope warnings non-blocking", async () => {
  const { root, git } = await initWorkflowRepository("workflow-cli");
  await addSourceFiles(root, git, 31, "large source batch");

  const result = await execFileAsync("node", [CHECK_WORKFLOW_SCRIPT], {
    cwd: root,
  });
  assert.match(result.stderr, /Warning:.*31 files changed/is);
});

test("the CLI accepts --change-shards for a large delivery batch", async () => {
  const { root, git } = await initWorkflowRepository("workflow-mapped-cli");
  await addSourceFiles(root, git, 31, "large source batch");

  const result = await execFileAsync(
    "node",
    [CHECK_WORKFLOW_SCRIPT, "--change-shards", "emdash-blueprint-change-pages"],
    { cwd: root },
  );
  assert.doesNotMatch(result.stderr, /Warning:.*files changed/is);
});

test("checkDecisionRecordLength accepts a decision at the limit", async () => {
  const { root, git } = await initGitRepository("decision-length-ok");
  await git(["checkout", "-q", "-b", "feat/decision-length"]);
  await writeFiles(root, {
    "blueprint/content/decisions/0124-decision-length.json": `${JSON.stringify({
      schemaVersion: 2,
      id: "0124",
      title: "Decision length",
      capabilities: ["platform/blueprint"],
      decision: "d".repeat(1000),
    })}\n`,
  });
  await git(["add", "-A"]);
  await git(["commit", "-q", "-m", "add decision"]);
  assert.deepEqual(await checkDecisionRecordLength(root), []);
});

test("checkDecisionRecordLength does not re-warn for an edited decision", async () => {
  const originalDecision = {
    schemaVersion: 2,
    id: "0123",
    title: "Existing decision",
    capabilities: ["platform/blueprint"],
    decision: "short",
  };
  const { root, git } = await initGitRepository(
    "decision-length-existing",
    async (directory) => {
      await writeFiles(directory, {
        "blueprint/content/decisions/0123-existing.json": `${JSON.stringify(originalDecision)}\n`,
      });
    },
  );
  await git(["checkout", "-q", "-b", "feat/decision-length-existing"]);
  await writeFiles(root, {
    "blueprint/content/decisions/0123-existing.json": `${JSON.stringify({ ...originalDecision, decision: "d".repeat(1001) })}\n`,
  });
  await git(["add", "-A"]);
  await git(["commit", "-q", "-m", "edit existing decision"]);
  assert.deepEqual(await checkDecisionRecordLength(root), []);
});

test("the CLI keeps oversized-decision warnings non-blocking", async () => {
  const { root, git } = await initWorkflowRepository("decision-length-cli");
  await writeFiles(root, {
    "blueprint/content/decisions/APP-0001-oversized.json": `${JSON.stringify({
      schemaVersion: 2,
      id: "APP-0001",
      title: "Oversized decision",
      capabilities: ["platform/blueprint"],
      decision: "d".repeat(1001),
    })}\n`,
  });
  await git(["add", "-A"]);
  await git(["commit", "-q", "-m", "add oversized decision"]);
  const result = await execFileAsync("node", [CHECK_WORKFLOW_SCRIPT], {
    cwd: root,
  });
  assert.match(result.stderr, /Warning:.*1001 characters/is);
});

const ADOPTED_PATH = "blueprint/content/decisions/0123-existing.json";
const ADOPTED = {
  schemaVersion: 2,
  id: "0123",
  title: "Existing decision",
  capabilities: ["platform/blueprint"],
  decision: "short",
};

const rewriteAdopted =
  (fields: Partial<typeof ADOPTED> & { supersededBy?: string }) =>
  (root: string) =>
    writeFiles(root, {
      [ADOPTED_PATH]: `${JSON.stringify({ ...ADOPTED, ...fields })}\n`,
    });

async function amendAdoptedDecision(
  prefix: string,
  edit: FixtureSeed,
  message = "amend",
) {
  const { root, git } = await initGitRepository(prefix, async (directory) => {
    await writeFiles(directory, {
      [ADOPTED_PATH]: `${JSON.stringify(ADOPTED)}\n`,
    });
  });
  await git(["checkout", "-q", "-b", `fast/${prefix}`]);
  await edit(root);
  await git(["add", "-A"]);
  await git(["commit", "-q", "-m", message]);
  return root;
}

test("checkDecisionImmutability allows setting supersededBy", async () => {
  const root = await amendAdoptedDecision(
    "immutable-superseded",
    rewriteAdopted({ supersededBy: "0124" }),
  );
  assert.deepEqual(await checkDecisionImmutability(root), []);
});

test("checkDecisionImmutability rejects changing another field", async () => {
  const root = await amendAdoptedDecision(
    "immutable-rewrite",
    rewriteAdopted({ decision: "rewritten", supersededBy: "0124" }),
  );
  const diagnostics = await checkDecisionImmutability(root);
  assert.equal(diagnostics.length, 1);
  assert.match(diagnostics[0]!, /0123-existing\.json \[decision-immutable\]/);
});

test("checkDecisionImmutability rejects deleting a decision", async () => {
  const root = await amendAdoptedDecision("immutable-delete", (directory) =>
    rm(path.join(directory, ADOPTED_PATH)),
  );
  const diagnostics = await checkDecisionImmutability(root);
  assert.equal(diagnostics.length, 1);
  assert.match(diagnostics[0]!, /\[decision-immutable\].*deleted/);
});

test("checkDecisionImmutability allows the first App decision", async () => {
  const root = await amendAdoptedDecision("immutable-new", (directory) =>
    writeFiles(directory, {
      "blueprint/content/decisions/APP-0001-new.json": `${JSON.stringify({ ...ADOPTED, id: "APP-0001" })}\n`,
    }),
  );
  assert.deepEqual(await checkDecisionImmutability(root), []);
});

test("checkDecisionImmutability rejects a new archived id, skipped App id and missing replacement", async () => {
  const root = await amendAdoptedDecision(
    "immutable-app-numbering",
    (directory) =>
      writeFiles(directory, {
        "blueprint/content/decisions/0124-new.json": JSON.stringify({
          ...ADOPTED,
          id: "0124",
        }),
        "blueprint/content/decisions/APP-0001-new.json": JSON.stringify({
          ...ADOPTED,
          id: "APP-0001",
          supersededBy: "APP-0005",
        }),
        "blueprint/content/decisions/APP-0003-new.json": JSON.stringify({
          ...ADOPTED,
          id: "APP-0003",
        }),
      }),
  );
  const diagnostics = (await checkDecisionImmutability(root)).join("\n");
  assert.match(diagnostics, /0124-new\.json.*new records must use APP-/);
  assert.match(diagnostics, /APP-0001-new\.json.*existing App record/);
  assert.match(diagnostics, /APP-0003-new\.json.*must use APP-0002/);
});

test("checkDecisionImmutability rejects duplicate and mismatched App ids", async () => {
  const root = await amendAdoptedDecision("immutable-app-id", (directory) =>
    writeFiles(directory, {
      "blueprint/content/decisions/APP-0001-first.json": JSON.stringify({
        ...ADOPTED,
        id: "APP-0001",
      }),
      "blueprint/content/decisions/APP-0001-second.json": JSON.stringify({
        ...ADOPTED,
        id: "APP-0002",
      }),
    }),
  );
  const diagnostics = (await checkDecisionImmutability(root)).join("\n");
  assert.match(diagnostics, /APP-0001-second\.json.*duplicate id APP-0001/);
  assert.match(
    diagnostics,
    /APP-0001-second\.json.*id must match the filename/,
  );
});

test("checkDecisionImmutability honours a Decision-Amend trailer for that record only", async () => {
  const rewrite = rewriteAdopted({ decision: "rewritten" });
  const approved = await amendAdoptedDecision(
    "immutable-trailer",
    rewrite,
    "amend\n\nDecision-Amend: 0123",
  );
  assert.deepEqual(await checkDecisionImmutability(approved), []);

  const other = await amendAdoptedDecision(
    "immutable-trailer-other",
    rewrite,
    "amend\n\nDecision-Amend: 0999",
  );
  assert.equal((await checkDecisionImmutability(other)).length, 1);
});

test("checkDecisionImmutability protects an App decision unless its trailer names it", async () => {
  const decisionPath = "blueprint/content/decisions/APP-0001-existing.json";
  const record = { ...ADOPTED, id: "APP-0001" };
  for (const [message, expected] of [
    ["amend", 1],
    ["amend\n\nDecision-Amend: APP-0001", 0],
  ] as const) {
    const { root, git } = await initGitRepository(
      "immutable-app-amend",
      (directory) =>
        writeFiles(directory, { [decisionPath]: JSON.stringify(record) }),
    );
    await git(["checkout", "-q", "-b", "fast/immutable-app-amend"]);
    await writeFiles(root, {
      [decisionPath]: JSON.stringify({ ...record, decision: "rewritten" }),
    });
    await git(["add", "-A"]);
    await git(["commit", "-q", "-m", message]);
    assert.equal((await checkDecisionImmutability(root)).length, expected);
  }
});

test("checkDecisionImmutability fails closed when the base cannot be compared", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "immutable-no-git-"));
  roots.push(root);
  const diagnostics = await checkDecisionImmutability(root);
  assert.equal(diagnostics.length, 1);
  assert.match(diagnostics[0]!, /\[decision-immutable\]: cannot compare/);
});

test("the CLI fails on a rewritten decision", async () => {
  const { root, git } = await initWorkflowRepository("immutable-cli");
  await git(["checkout", "-q", "main"]);
  await writeFiles(root, { [ADOPTED_PATH]: `${JSON.stringify(ADOPTED)}\n` });
  await git(["add", "-A"]);
  await git(["commit", "-q", "-m", "adopt"]);
  await git(["checkout", "-q", "feat/immutable-cli"]);
  await git(["merge", "-q", "--ff-only", "main"]);
  await rewriteAdopted({ decision: "rewritten" })(root);
  await git(["add", "-A"]);
  await git(["commit", "-q", "-m", "rewrite"]);
  await assert.rejects(
    execFileAsync("node", [CHECK_WORKFLOW_SCRIPT], { cwd: root }),
    (error: { stderr: string }) => /\[decision-immutable\]/.test(error.stderr),
  );
});

const REMOVED_SOURCE = "src/lib/errors.ts";
const NAMING_DECISION_PATH =
  "blueprint/content/decisions/0033-error-catalogue.json";
const namingDecision = (
  fields: Partial<typeof ADOPTED> & {
    supersededBy?: string;
    consequences?: string[];
    context?: string;
    alternatives?: { option: string; reason: string }[];
  } = {},
) =>
  `${JSON.stringify({ ...ADOPTED, id: "0033", decision: "Report NETWORK_TIMEOUT when the request stalls.", ...fields })}\n`;

async function removeIdentifier(
  prefix: string,
  {
    seed = {},
    change = {},
  }: { seed?: FixtureFiles; change?: FixtureFiles } = {},
) {
  const { root, git } = await initGitRepository(prefix, (directory) =>
    writeFiles(directory, {
      [REMOVED_SOURCE]:
        'export const NETWORK_TIMEOUT = "network-timeout";\nexport const RETRY_LIMIT = 3;\n',
      ...seed,
    }),
  );
  await git(["checkout", "-q", "-b", `fast/${prefix}`]);
  await writeFiles(root, {
    [REMOVED_SOURCE]: "export const RETRY_LIMIT = 3;\n",
    ...change,
  });
  await git(["add", "-A"]);
  await git(["commit", "-q", "-m", "remove"]);
  return root;
}

test("checkRemovedIdentifiers reports a decision record and a Feature page that still name a removed identifier", async () => {
  const root = await removeIdentifier("removed-named", {
    seed: {
      [NAMING_DECISION_PATH]: namingDecision(),
      "blueprint/content/features/errors/index.mdx":
        "Shows `NETWORK_TIMEOUT` as a retry prompt.\n",
    },
  });
  const diagnostics = await checkRemovedIdentifiers(root);
  assert.equal(diagnostics.length, 2);
  assert.match(
    diagnostics.join("\n"),
    /0033-error-catalogue\.json \[removed-identifier\]: names NETWORK_TIMEOUT, which this diff removes from src/,
  );
  assert.match(
    diagnostics.join("\n"),
    /features\/errors\/index\.mdx \[removed-identifier\]: names NETWORK_TIMEOUT/,
  );
});

test("checkRemovedIdentifiers ignores a superseded decision record", async () => {
  const root = await removeIdentifier("removed-superseded", {
    seed: { [NAMING_DECISION_PATH]: namingDecision({ supersededBy: "0034" }) },
  });
  assert.deepEqual(await checkRemovedIdentifiers(root), []);
});

test("checkRemovedIdentifiers ignores an identifier the diff moves to another src file", async () => {
  const root = await removeIdentifier("removed-moved", {
    seed: { [NAMING_DECISION_PATH]: namingDecision() },
    change: {
      "src/lib/network.ts":
        'export const NETWORK_TIMEOUT = "network-timeout";\n',
    },
  });
  assert.deepEqual(await checkRemovedIdentifiers(root), []);
});

test("checkRemovedIdentifiers ignores a decision record the same diff adds", async () => {
  const root = await removeIdentifier("removed-new-record", {
    change: { [NAMING_DECISION_PATH]: namingDecision() },
  });
  assert.deepEqual(await checkRemovedIdentifiers(root), []);
});

test("checkRemovedIdentifiers ignores a name only a record's context or alternatives hold", async () => {
  const root = await removeIdentifier("removed-history-fields", {
    seed: {
      [NAMING_DECISION_PATH]: namingDecision({
        decision: "Report a connection error when the request stalls.",
        context: "NETWORK_TIMEOUT was reported for every stall.",
        alternatives: [
          { option: "Keep NETWORK_TIMEOUT", reason: "Too vague." },
        ],
      }),
    },
  });
  assert.deepEqual(await checkRemovedIdentifiers(root), []);
});

test("checkRemovedIdentifiers reports a name a record's consequences hold", async () => {
  const root = await removeIdentifier("removed-consequences", {
    seed: {
      [NAMING_DECISION_PATH]: namingDecision({
        decision: "Report a connection error when the request stalls.",
        consequences: ["Clients retry on NETWORK_TIMEOUT."],
      }),
    },
  });
  const diagnostics = await checkRemovedIdentifiers(root);
  assert.equal(diagnostics.length, 1);
  assert.match(
    diagnostics[0]!,
    /0033-error-catalogue\.json \[removed-identifier\]: names NETWORK_TIMEOUT/,
  );
});

test("checkRemovedIdentifiers reports a name that starts a line of a record's decision", async () => {
  const root = await removeIdentifier("removed-after-newline", {
    seed: {
      [NAMING_DECISION_PATH]: namingDecision({
        decision: "Report stalls.\nNETWORK_TIMEOUT names them.",
      }),
    },
  });
  assert.equal((await checkRemovedIdentifiers(root)).length, 1);
});

test("checkRemovedIdentifiers ignores a name only a removed comment held", async () => {
  const root = await removeIdentifier("removed-comment", {
    seed: {
      [REMOVED_SOURCE]:
        "// Typed with TypeScript.\n/* TypeScript */\nexport const RETRY_LIMIT = 3;\n",
      [NAMING_DECISION_PATH]: namingDecision({ decision: "Use TypeScript." }),
    },
  });
  assert.deepEqual(await checkRemovedIdentifiers(root), []);
});

test("checkRemovedIdentifiers fails closed when the base cannot be compared", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "removed-no-git-"));
  roots.push(root);
  const diagnostics = await checkRemovedIdentifiers(root);
  assert.equal(diagnostics.length, 1);
  assert.match(diagnostics[0]!, /\[removed-identifier\]: cannot compare/);
});
