import { execFileSync } from "node:child_process";

import {
  APP_BUILD_IGNORES,
  BLUEPRINT_INPUTS,
  BLUEPRINT_PREVIEW_EXCLUDES,
  DEPENDENCY_INPUTS,
  STORYBOOK_EXCLUDES,
  STORYBOOK_INPUTS,
  STORYBOOK_SKIPPED_BRANCHES,
} from "./build-inputs.ts";

const REPOSITORY_URL = "https://github.com/andrewck24/volleybro.git";

const MAIN_REF = "refs/preview-build/main";
const GIT_TIMEOUT_MS = 90_000;

export type Target = "app" | "blueprint" | "storybook";
export type Decision = { build: boolean; reason: string };

const matches = (patterns: RegExp[], path: string) =>
  patterns.some((pattern) => pattern.test(path));

const IS_INPUT: Record<Target, (path: string) => boolean> = {
  app: (path) => !matches(APP_BUILD_IGNORES, path),
  blueprint: (path) =>
    !matches(BLUEPRINT_PREVIEW_EXCLUDES, path) &&
    (DEPENDENCY_INPUTS.has(path) || matches(BLUEPRINT_INPUTS, path)),
  storybook: (path) =>
    !matches(STORYBOOK_EXCLUDES, path) &&
    (DEPENDENCY_INPUTS.has(path) || matches(STORYBOOK_INPUTS, path)),
};

const build = (reason: string): Decision => ({ build: true, reason });
const skip = (reason: string): Decision => ({ build: false, reason });

function changedSinceMain(cwd: string, sha: string): Decision | string[] {
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      timeout: GIT_TIMEOUT_MS,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    }).trim();
  const isShallow = () =>
    git("rev-parse", "--is-shallow-repository") === "true";

  if (git("rev-parse", "HEAD") !== sha) {
    return build("the checkout is not the deployed commit");
  }
  git(
    "fetch",
    "--quiet",
    "--no-tags",
    "--filter=blob:none",
    ...(isShallow() ? ["--unshallow"] : []),
    REPOSITORY_URL,
    `+refs/heads/main:${MAIN_REF}`,
    sha,
  );
  if (isShallow()) return build("the history is incomplete");
  const [base, another] = git("merge-base", "--all", MAIN_REF, sha).split("\n");
  if (!base || another) return build("there is no single merge base");

  return git("diff", "--name-only", "--no-renames", "-z", base, sha)
    .split("\0")
    .filter(Boolean);
}

export function previewDecision(
  target: Target,
  cwd: string,
  env: NodeJS.ProcessEnv,
): Decision {
  const branch = env.WORKERS_CI_BRANCH;
  if (target === "app") {
    if (env.VERCEL_ENV !== "preview") return build("not a preview");
  } else {
    if (!branch || branch === "main") return build("not a preview branch");
    if (target === "storybook" && STORYBOOK_SKIPPED_BRANCHES.has(branch)) {
      return skip(`${branch} is a release branch`);
    }
  }

  const sha =
    target === "app" ? env.VERCEL_GIT_COMMIT_SHA : env.WORKERS_CI_COMMIT_SHA;
  if (!sha) return build("the deployed commit is unknown");

  try {
    const changed = changedSinceMain(cwd, sha);
    if (!Array.isArray(changed)) return changed;
    if (changed.length === 0) return build("nothing differs from main");
    const input = changed.find(IS_INPUT[target]);
    return input
      ? build(`${input} changed`)
      : skip(`none of the ${changed.length} changed files is read`);
  } catch (error) {
    const [summary] = (error as Error).message.split("\n");
    return build(`the comparison failed: ${summary}`);
  }
}
