#!/usr/bin/env node

import { lstat, readFile, readdir, readlink, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

import { parseDecisionRecord } from "../blueprint/src/lib/decision-record.ts";
import { git, resolveScopeBase } from "./git-scope.ts";

const GUIDANCE_IMPORT = "@AGENTS.md";
const SECTION_REFERENCE = /§\s?\d|\bsection\s*\d/i;
const FEATURE_CONTENT = "blueprint/content/features";
const DECISION_LENGTH_SOFT_LIMIT = 1000;

async function validateGuidanceImport(root: string) {
  const filePath = path.join(root, "CLAUDE.md");
  if (!(await exists(filePath))) {
    return ["CLAUDE.md [guidance-import]: file is missing"];
  }

  const content = await readFile(filePath, "utf8");
  if (content !== GUIDANCE_IMPORT && content !== `${GUIDANCE_IMPORT}\n`) {
    return [
      `CLAUDE.md [guidance-import]: must contain exactly "${GUIDANCE_IMPORT}"`,
    ];
  }

  return [];
}

function validateSectionReferences(relativePath: string, content: string) {
  if (!SECTION_REFERENCE.test(content)) return [];
  return [
    `${relativePath} [section-reference]: must not reference a section number; state the rule instead of citing its position`,
  ];
}

async function validateSharedSkills(root: string) {
  const diagnostics = [];
  const ignorePath = path.join(root, ".gitignore");

  if (await exists(ignorePath)) {
    const ignored = await readFile(ignorePath, "utf8");
    if (/^\/?\.agents\/$/m.test(ignored)) {
      diagnostics.push(
        ".gitignore [shared-skills]: .agents/ must be eligible for Git tracking",
      );
    }
  }

  const lockPath = path.join(root, "skills-lock.json");
  if (!(await exists(lockPath))) {
    diagnostics.push("skills-lock.json [shared-skills]: file is missing");
    return diagnostics;
  }

  let skillNames;
  try {
    const lock = JSON.parse(await readFile(lockPath, "utf8")) as {
      skills?: object;
    };
    skillNames = Object.keys(lock.skills ?? {});
  } catch (error) {
    diagnostics.push(
      `skills-lock.json [shared-skills]: invalid JSON: ${(error as Error).message}`,
    );
    return diagnostics;
  }

  for (const skillName of skillNames) {
    const target = path.join(root, ".agents", "skills", skillName, "SKILL.md");
    if (!(await exists(target))) {
      diagnostics.push(
        `.agents/skills/${skillName}/SKILL.md [shared-skills]: installed skill target is missing`,
      );
    }

    const bridge = path.join(root, ".claude", "skills", skillName);
    if (!(await exists(bridge))) {
      diagnostics.push(
        `.claude/skills/${skillName} [shared-skills]: provider skill bridge is missing or broken`,
      );
      continue;
    }

    const stats = await lstat(bridge);
    if (!stats.isSymbolicLink()) {
      diagnostics.push(
        `.claude/skills/${skillName} [shared-skills]: provider skill bridge must be a symlink`,
      );
      continue;
    }

    const resolved = path.resolve(path.dirname(bridge), await readlink(bridge));
    const expected = path.join(root, ".agents", "skills", skillName);
    if (resolved !== expected) {
      diagnostics.push(
        `.claude/skills/${skillName} [shared-skills]: symlink must target .agents/skills/${skillName}`,
      );
    }
  }

  return diagnostics;
}

const SKILL_ADAPTERS = "docs/agents/skill-adapters.md";
const SKILL_ADAPTER_ROW = /^\|\s*`([^`]+)`\s*\|(.*)\|\s*$/;
const BACKTICKED = /`([^`]+)`/g;

async function validateSkillAdapters(root: string, agentsContent: string) {
  const lockPath = path.join(root, "skills-lock.json");
  let locked: string[] = [];
  try {
    locked = Object.keys(
      JSON.parse(await readFile(lockPath, "utf8")).skills ?? {},
    );
  } catch {}
  const skillsDirectory = path.join(root, ".agents", "skills");
  const installed = (await exists(skillsDirectory))
    ? (await readdir(skillsDirectory, { withFileTypes: true }))
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
    : [];
  const skills = new Set([...locked, ...installed]);

  const diagnostics = [];
  if (!agentsContent.includes(SKILL_ADAPTERS)) {
    diagnostics.push(
      `AGENTS.md [skill-adapter]: must point to ${SKILL_ADAPTERS}, so every agent finds a skill's adapters`,
    );
  }
  const tablePath = path.join(root, SKILL_ADAPTERS);
  if (!(await exists(tablePath))) {
    diagnostics.push(`${SKILL_ADAPTERS} [skill-adapter]: file is missing`);
    return diagnostics;
  }
  const table = await readFile(tablePath, "utf8");
  const rows = new Map<string, string>();
  for (const line of table.split(/\r?\n/)) {
    const [, skill, cell] = line.match(SKILL_ADAPTER_ROW) ?? [];
    if (skill && cell !== undefined) rows.set(skill, cell.trim());
  }

  for (const [skill, cell] of rows) {
    if (!skills.has(skill)) {
      diagnostics.push(
        `${SKILL_ADAPTERS} [skill-adapter]: row ${skill} names no installed skill`,
      );
    }
    const adapters = [...cell.matchAll(BACKTICKED)].map(
      ([, adapter]) => adapter!,
    );
    if (adapters.length === 0) {
      diagnostics.push(
        `${SKILL_ADAPTERS} [skill-adapter]: row ${skill} must list adapter paths in backticks; a skill with no adapter has no row`,
      );
    }
    for (const adapter of adapters) {
      if (!(await exists(path.join(root, adapter)))) {
        diagnostics.push(
          `${SKILL_ADAPTERS} [skill-adapter]: ${skill} names ${adapter}, which does not exist`,
        );
      }
    }
  }
  return diagnostics;
}

async function exists(filePath: string) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

async function listFiles(directory: string): Promise<string[]> {
  if (!(await exists(directory))) return [];

  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name);
      return entry.isDirectory() ? listFiles(entryPath) : [entryPath];
    }),
  );
  return nested.flat();
}

const SVG_TEXT_OPEN_ON_OWN_LINE = /<text\b[^>]*>[ \t]*\r?\n/;

function withoutFencedCode(content: string) {
  let fence: { character: string; length: number } | undefined;
  return content
    .split(/\r?\n/)
    .map((line) => {
      const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
      if (!fence && marker) {
        fence = { character: marker.charAt(0), length: marker.length };
        return "";
      }
      if (fence) {
        const closing = new RegExp(
          `^ {0,3}${fence.character}{${fence.length},}[ \\t]*$`,
          "u",
        );
        if (closing.test(line)) fence = undefined;
        return "";
      }
      return line;
    })
    .join("\n");
}

async function validateMdxSource(root: string) {
  const diagnostics = [];
  const directory = path.join(root, FEATURE_CONTENT);
  for (const filePath of await listFiles(directory)) {
    if (!filePath.endsWith(".mdx")) continue;
    const content = await readFile(filePath, "utf8");
    if (SVG_TEXT_OPEN_ON_OWN_LINE.test(withoutFencedCode(content))) {
      diagnostics.push(
        `${path.relative(root, filePath)} [blueprint-svg-text]: an SVG <text> opening tag must be followed by content on the same line`,
      );
    }
  }

  return diagnostics;
}

const TEST_TIER_SUFFIX = /\.(test|spec|itest|e2e)\.[cm]?[jt]sx?$/;
const TEST_TIER_HOMES: Record<string, { pattern: RegExp; name: string }> = {
  itest: {
    pattern: /^test\/integration\/(api|persistence)\//,
    name: "under test/integration/api/ or test/integration/persistence/",
  },
  e2e: {
    pattern: /^test\/(e2e|signed-in)\//,
    name: "under test/e2e/ or test/signed-in/",
  },
};

async function validateTestTiers(root: string) {
  const files = (
    await Promise.all(
      ["src", "test"].map((dir) => listFiles(path.join(root, dir))),
    )
  )
    .flat()
    .map((filePath) => path.relative(root, filePath).split(path.sep).join("/"));

  const diagnostics = [];
  for (const relativePath of files) {
    const suffix = relativePath.match(TEST_TIER_SUFFIX)?.[1];
    if (!suffix) continue;
    if (suffix === "spec") {
      diagnostics.push(
        `${relativePath} [test-tier]: name a unit test .test, not .spec`,
      );
      continue;
    }
    const home = TEST_TIER_HOMES[suffix];
    const misplaced = home
      ? !home.pattern.test(relativePath)
      : relativePath.startsWith("test/");
    if (misplaced) {
      diagnostics.push(
        `${relativePath} [test-tier]: a .${suffix} file belongs ${home?.name ?? "beside its code in src/"}`,
      );
    }
  }
  return diagnostics;
}

export async function checkWorkflow(root = process.cwd()) {
  const diagnostics = await validateGuidanceImport(root);
  const agentsPath = path.join(root, "AGENTS.md");
  if (!(await exists(agentsPath))) {
    diagnostics.push("AGENTS.md [skill-adapter]: file is missing");
  } else {
    const content = await readFile(agentsPath, "utf8");
    diagnostics.push(
      ...validateSectionReferences("AGENTS.md", content),
      ...(await validateSkillAdapters(root, content)),
    );
  }

  diagnostics.push(...(await validateTestTiers(root)));
  diagnostics.push(...(await validateMdxSource(root)));
  diagnostics.push(...(await validateSharedSkills(root)));

  return diagnostics.sort();
}

export async function checkDecisionRecordLength(root: string) {
  const base = await resolveScopeBase(root);

  let added;
  try {
    const output = await git(root, [
      "diff",
      "--name-only",
      "--diff-filter=A",
      `${base}...HEAD`,
      "--",
      "blueprint/content/decisions",
    ]);
    added = output ? output.split("\n") : [];
  } catch {
    return [];
  }

  const diagnostics = [];
  for (const relativePath of added) {
    let record: { decision?: string };
    try {
      record = JSON.parse(
        await readFile(path.join(root, relativePath), "utf8"),
      );
    } catch {
      continue;
    }

    const length = record.decision?.length ?? 0;
    if (length > DECISION_LENGTH_SOFT_LIMIT) {
      diagnostics.push(
        `${relativePath} [decision-length]: decision is ${length} characters, past the soft target of ${DECISION_LENGTH_SOFT_LIMIT}; split the record or move detail into context or consequences`,
      );
    }
  }

  return diagnostics;
}

const DECISIONS_DIR = "blueprint/content/decisions";
const APP_FILENAME = /^(APP-\d{4})-[a-z0-9-]+\.json$/;
const AMENDABLE_ID = /^((?:APP-)?\d{4})-/;
const NON_APP_CAPABILITY =
  /^platform\/(delivery-workflow|testing|blueprint)(\/|$)/;
const AMEND_TRAILER = "Decision-Amend";

export async function checkDecisionImmutability(root: string) {
  const base = await resolveScopeBase(root);

  let mergeBase;
  let changes;
  let amended;
  let headPaths;
  let basePaths;
  try {
    mergeBase = await git(root, ["merge-base", base, "HEAD"]);
    changes = (
      await git(root, [
        "diff",
        "--name-status",
        "--no-renames",
        mergeBase,
        "HEAD",
        "--",
        DECISIONS_DIR,
      ])
    )
      .split("\n")
      .filter(Boolean)
      .map(
        (line) => line.split("\t") as [status: string, relativePath: string],
      );
    if (!changes.length) return [];
    const listRecords = async (revision: string) =>
      (
        await git(root, [
          "ls-tree",
          "-r",
          "--name-only",
          revision,
          "--",
          DECISIONS_DIR,
        ])
      )
        .split("\n")
        .filter(Boolean);
    headPaths = await listRecords("HEAD");
    basePaths = await listRecords(mergeBase);
    amended = new Set(
      (
        await git(root, [
          "log",
          `${mergeBase}..HEAD`,
          `--format=%(trailers:key=${AMEND_TRAILER},valueonly)`,
        ])
      )
        .split("\n")
        .map((value) => value.trim())
        .filter(Boolean),
    );
  } catch (error) {
    return [
      `${DECISIONS_DIR} [decision-immutable]: cannot compare against ${base} (${(error as Error).message.split("\n")[0]}); fetch the base history so the check can run`,
    ];
  }

  const diagnostics = await checkAppDecisionNumbers(root, headPaths, basePaths);
  for (const [status, relativePath] of changes) {
    if (status === "A") continue;
    const id = AMENDABLE_ID.exec(path.basename(relativePath))?.[1];
    if (id && amended.has(id)) continue;

    const approval = `or add a "${AMEND_TRAILER}: ${id ?? "<id>"}" trailer the developer approved`;
    if (status === "D") {
      diagnostics.push(
        `${relativePath} [decision-immutable]: an adopted decision is not deleted; set supersededBy on it (${approval})`,
      );
      continue;
    }

    let isUnchanged = false;
    try {
      const before = JSON.parse(
        await git(root, ["show", `${mergeBase}:${relativePath}`]),
      );
      const after = JSON.parse(
        await git(root, ["show", `HEAD:${relativePath}`]),
      );
      delete before.supersededBy;
      delete after.supersededBy;
      isUnchanged = isDeepStrictEqual(before, after);
    } catch {}
    if (!isUnchanged) {
      diagnostics.push(
        `${relativePath} [decision-immutable]: an adopted decision may change only supersededBy; record a new decision and supersede this one (${approval})`,
      );
    }
  }

  return diagnostics;
}

function appId(file: string) {
  return APP_FILENAME.exec(path.basename(file))?.[1];
}

async function checkAppDecisionNumbers(
  root: string,
  files: string[],
  baseFiles: string[],
) {
  const diagnostics = [];
  const pathsById = new Map<string, string>();
  for (const file of files) {
    const id = appId(file);
    if (!id) {
      diagnostics.push(
        `${file} [decision-number]: expected an APP-xxxx-<slug>.json filename`,
      );
    } else if (pathsById.has(id)) {
      diagnostics.push(`${file} [decision-number]: duplicate id ${id}`);
    } else {
      pathsById.set(id, file);
    }
  }
  const baseIds = new Set(baseFiles.map(appId));
  const number = (id: string) => Number(id.slice("APP-".length));
  let highest = Math.max(
    0,
    ...[...baseIds].flatMap((id) => (id ? [number(id)] : [])),
  );
  for (const id of [...pathsById.keys()].sort()) {
    if (baseIds.has(id)) continue;
    const expected = `APP-${String(highest + 1).padStart(4, "0")}`;
    if (id !== expected) {
      diagnostics.push(
        `${pathsById.get(id)} [decision-number]: a new record must use ${expected}, the highest App number plus one`,
      );
      break;
    }
    highest += 1;
  }
  const recordDiagnostics = await Promise.all(
    files.map(async (file) => {
      try {
        const record = parseDecisionRecord(
          JSON.parse(await git(root, ["show", `HEAD:${file}`])),
        );
        if (record.id !== appId(file)) {
          throw new Error("id must match the filename");
        }
        if (record.supersededBy && !pathsById.has(record.supersededBy)) {
          throw new Error("supersededBy must identify an existing App record");
        }
        return record.capabilities
          .filter((capability) => NON_APP_CAPABILITY.test(capability))
          .map(
            (capability) =>
              `${file} [decision-scope]: a decision record covers App behaviour or App architecture only, not ${capability}; state the rule in the document that owns it`,
          );
      } catch (error) {
        return [`${file} [decision-number]: ${(error as Error).message}`];
      }
    }),
  );
  return [...diagnostics, ...recordDiagnostics.flat()];
}

const SOURCE_CODE_PATHSPECS = ["ts", "tsx", "js"].map(
  (ext) => `:(glob)src/**/*.${ext}`,
);
const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*)/;
const IDENTIFIER_TOKEN = /[A-Za-z_][A-Za-z0-9_]*/g;
const IDENTIFIER_SHAPES = [
  /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/,
  /^[a-z][a-z0-9]*(?:[A-Z][a-z0-9]*)+$/,
  /^[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+$/,
];
const GREP_NO_MATCH = 1;

function isIdentifier(token: string) {
  return IDENTIFIER_SHAPES.some((shape) => shape.test(token));
}

async function grepAtHead(
  root: string,
  names: string[],
  pathspecs: string[],
  flags: string[],
) {
  if (names.length === 0) return [];
  try {
    const output = await git(root, [
      "grep",
      "-F",
      ...flags,
      ...names.flatMap((name) => ["-e", name]),
      "HEAD",
      "--",
      ...pathspecs,
    ]);
    return output.split("\n").filter(Boolean);
  } catch (error) {
    if ((error as { code?: number }).code === GREP_NO_MATCH) return [];
    throw error;
  }
}

const CURRENT_RULE_FIELDS = ["title", "decision", "consequences"] as const;

function namesWord(text: string, word: string) {
  return new RegExp(`(?<![A-Za-z0-9_])${word}(?![A-Za-z0-9_])`).test(text);
}

async function currentRuleText(root: string, relativePath: string) {
  const content = await git(root, ["show", `HEAD:${relativePath}`]);
  let record: { supersededBy?: string } & Partial<
    Record<(typeof CURRENT_RULE_FIELDS)[number], string | string[]>
  >;
  try {
    record = JSON.parse(content);
  } catch {
    return content;
  }
  if (record.supersededBy) return "";
  return CURRENT_RULE_FIELDS.flatMap((field) => record[field] ?? []).join("\n");
}

export async function checkRemovedIdentifiers(root: string) {
  const base = await resolveScopeBase(root);
  let removed;
  let featureMentions: [relativePath: string, identifier: string][];
  let decisionMentions: [relativePath: string, identifier: string][];
  try {
    const mergeBase = await git(root, ["merge-base", base, "HEAD"]);
    const removedLines = (
      await git(root, [
        "diff",
        "-U0",
        "--no-renames",
        mergeBase,
        "HEAD",
        "--",
        ...SOURCE_CODE_PATHSPECS,
      ])
    )
      .split("\n")
      .filter((line) => line.startsWith("-") && !line.startsWith("---"))
      .map((line) => line.slice(1))
      .filter((line) => !COMMENT_LINE.test(line));
    const candidates = [
      ...new Set(
        removedLines.flatMap((line) =>
          (line.match(IDENTIFIER_TOKEN) ?? []).filter(isIdentifier),
        ),
      ),
    ];
    const remaining = new Set(
      await grepAtHead(root, candidates, ["src"], ["-o", "-w", "-h"]),
    );
    removed = candidates.filter((candidate) => !remaining.has(candidate));
    const addedRecords = new Set(
      (
        await git(root, [
          "diff",
          "--name-only",
          "--diff-filter=A",
          mergeBase,
          "HEAD",
          "--",
          DECISIONS_DIR,
        ])
      )
        .split("\n")
        .filter(Boolean),
    );
    featureMentions = (
      await grepAtHead(root, removed, [FEATURE_CONTENT], ["-o", "-w"])
    ).map(
      (line) => line.match(/^HEAD:(.+):([^:]+)$/)!.slice(1) as [string, string],
    );
    decisionMentions = [];
    for (const line of await grepAtHead(
      root,
      removed,
      [DECISIONS_DIR],
      ["-l"],
    )) {
      const relativePath = line.replace(/^HEAD:/, "");
      if (addedRecords.has(relativePath)) continue;
      const text = await currentRuleText(root, relativePath);
      for (const identifier of removed) {
        if (namesWord(text, identifier)) {
          decisionMentions.push([relativePath, identifier]);
        }
      }
    }
  } catch (error) {
    return [
      `src [removed-identifier]: cannot compare against ${base} (${(error as Error).message.split("\n")[0]}); fetch the base history so the check can run`,
    ];
  }

  const diagnostics = new Set<string>();
  for (const [relativePath, identifier] of [
    ...featureMentions,
    ...decisionMentions,
  ]) {
    diagnostics.add(
      `${relativePath} [removed-identifier]: names ${identifier}, which this diff removes from src; update the mention (decision records follow docs/agents/domain.md, Decision-Amend)`,
    );
  }
  return [...diagnostics];
}

async function main() {
  const diagnostics = [
    ...(await checkWorkflow()),
    ...(await checkDecisionImmutability(process.cwd())),
    ...(await checkRemovedIdentifiers(process.cwd())),
  ];
  const warnings = await checkDecisionRecordLength(process.cwd());

  for (const warning of warnings) console.warn(`Warning: ${warning}`);

  if (diagnostics.length === 0) {
    console.log("Workflow conformance passed.");
    return;
  }

  console.error("Workflow conformance failed:\n");
  for (const diagnostic of diagnostics) console.error(`- ${diagnostic}`);
  process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
