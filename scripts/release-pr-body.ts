#!/usr/bin/env node
import { readFile } from "node:fs/promises";

import { fromMarkdown } from "mdast-util-from-markdown";

const MAX_GITHUB_PR_BODY_CHARS = 60_000;

type MarkdownNode = ReturnType<typeof fromMarkdown>["children"][number];
type Heading = Extract<MarkdownNode, { type: "heading" }>;
type Inline = Heading["children"][number];
type ReleaseNotes = { packageName: string; version: string; changelog: string };

function textContent(node: Inline): string {
  if (node.type === "text" || node.type === "inlineCode") return node.value;
  return ("children" in node ? node.children : []).map(textContent).join("");
}

function versionOf(heading: Heading) {
  return heading.children
    .map(textContent)
    .join("")
    .trim()
    .match(/^(\d+\.\d+\.\d+(?:-[\da-z.-]+)?)(?:\s|$)/i)?.[1];
}

function changelogEntryForVersion(changelog: string, version: string) {
  const headings = fromMarkdown(changelog).children.filter(
    (node): node is Heading => node.type === "heading" && node.depth === 2,
  );
  const index = headings.findIndex((heading) => versionOf(heading) === version);
  const position = headings[index]?.position;
  if (!position) {
    throw new Error(`CHANGELOG.md has no version heading for ${version}`);
  }

  const nextHeading = headings[index + 1];
  const entry = changelog
    .slice(position.end.offset, nextHeading?.position?.start.offset)
    .trim();
  if (!entry) throw new Error(`CHANGELOG.md has an empty entry for ${version}`);
  return entry;
}

export function buildReleasePrBody({
  packageName,
  version,
  changelog,
}: ReleaseNotes) {
  const entry = changelogEntryForVersion(changelog, version);
  const body = [
    "This Changesets version PR contains the release notes accumulated on `main` for this candidate. Review them before merging. Merging by the release owner starts the release. If that run fails or someone else merged, the release owner dispatches `production-release.yml` on `main` with `mode=normal-retry`, this PR's number and its merge SHA. The production acceptance rule still applies.",
    "",
    "# Releases",
    "",
    `## ${packageName}@${version}`,
    "",
    entry,
    "",
    "## 摘要",
    "",
    `本 PR 彙整 ${packageName}@${version} 的發行說明。由發行負責人審閱並合併後啟動發行流程。`,
    "",
  ].join("\n");

  if (body.length > MAX_GITHUB_PR_BODY_CHARS) {
    throw new Error(
      `Release notes for ${packageName}@${version} exceed GitHub's ${MAX_GITHUB_PR_BODY_CHARS}-character PR body limit`,
    );
  }
  return body;
}

async function main() {
  const [{ name: packageName, version }, changelog]: [
    { name: string; version: string },
    string,
  ] = await Promise.all([
    readFile("package.json", "utf8").then(JSON.parse),
    readFile("CHANGELOG.md", "utf8"),
  ]);
  process.stdout.write(buildReleasePrBody({ packageName, version, changelog }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
