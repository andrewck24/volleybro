import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { fromMarkdown } from "mdast-util-from-markdown";

type PrBody = {
  body: string | null | undefined;
  headRef: string;
  authorLogin?: string;
  commits?: string[];
};

const RELEASE_BRANCH = "changeset-release/main";
const HASH = /\b[0-9a-f]{7,40}\b/gi;

function namesOneOf(body: string, commits: string[]) {
  return (body.match(HASH) ?? []).some((hash) =>
    commits.some((commit) => commit.startsWith(hash.toLowerCase())),
  );
}

export function validatePrBody({
  body,
  headRef,
  authorLogin,
  commits = [],
}: PrBody): string | undefined {
  if (!body?.trim()) return "Enter a PR description or release notes.";
  if (authorLogin === "dependabot[bot]") return;

  const lastSection = fromMarkdown(body).children.findLast(
    (node) => node.type === "heading" && node.depth <= 2,
  );
  const lastHeading = lastSection?.position
    ? body.slice(
        lastSection.position.start.offset,
        lastSection.position.end.offset,
      )
    : "";
  if (!/^##[ \t]+摘要(?:[ \t]+#+)?[ \t]*$/.test(lastHeading)) {
    return "End the PR description with a ## 摘要 section.";
  }
  if (headRef.startsWith("fast/")) {
    return /\bFast path\b/.test(body)
      ? undefined
      : 'Mention "Fast path" in the PR description.';
  }
  if (headRef !== RELEASE_BRANCH && !namesOneOf(body, commits)) {
    return "Name the reviewed commit in the PR description: a short or full hash of a commit in this pull request.";
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { pull_request: pr } = JSON.parse(
    readFileSync(process.env.GITHUB_EVENT_PATH ?? "", "utf8"),
  );
  const error = validatePrBody({
    body: pr.body,
    headRef: pr.head.ref,
    authorLogin: pr.user.login,
    commits: execFileSync(
      "git",
      ["rev-list", `${pr.base.sha}..${pr.head.sha}`],
      {
        encoding: "utf8",
      },
    ).split("\n"),
  });
  if (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
