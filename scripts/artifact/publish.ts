import { execFileSync } from "node:child_process";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { z } from "zod";

import { git } from "./git-diff.ts";

export const REPOSITORY = "andrewck24/volleybro";
const commit = z.string().regex(/^[a-f0-9]{40}$/);
const pullSchema = z.object({
  state: z.literal("open"),
  title: z.string(),
  head: z.object({
    sha: commit,
    repo: z.object({ full_name: z.literal(REPOSITORY) }),
  }),
  base: z.object({
    sha: commit,
    ref: z.literal("main"),
    repo: z.object({ full_name: z.literal(REPOSITORY) }),
  }),
});
const artifactSchema = z.object({
  number: z.number().int().positive(),
  type: z.literal("embedded_html"),
  name: z.string(),
  commit_oid: commit,
  body: z.string(),
});

export const localHead = () => git("rev-parse", "HEAD").trim();

function endpoint(number: string) {
  if (!/^[1-9]\d*$/.test(number)) throw new Error("Expected a PR number");
  return `repos/${REPOSITORY}/pulls/${number}`;
}

function gh(args: string[], input?: string): unknown {
  return JSON.parse(
    execFileSync("gh", ["api", ...args], {
      encoding: "utf8",
      input,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["pipe", "pipe", "inherit"],
    }),
  );
}

export function readPull(number: string) {
  return pullSchema.parse(gh([endpoint(number)]));
}

export function retainedFile(directory: string, file: string) {
  if (
    !file ||
    isAbsolute(file) ||
    file.split(/[\\/]/).includes("..") ||
    file.includes("\\")
  )
    throw new Error("Invalid artifact file path");
  const root = realpathSync(directory);
  const target = realpathSync(resolve(root, file));
  const rel = relative(root, target);
  if (
    !rel ||
    isAbsolute(rel) ||
    rel === ".." ||
    rel.startsWith(".." + sep) ||
    !statSync(target).isFile()
  )
    throw new Error("Artifact file escapes output directory");
  return readFileSync(target);
}

function assertPull(number: string, head: string, base?: string) {
  const pull = readPull(number);
  const local = localHead();
  if (local !== head)
    throw new Error(
      `The artifact is for ${head} but local HEAD is ${local}: build it again`,
    );
  if (pull.head.sha !== head)
    throw new Error(
      `PR head is ${pull.head.sha} but local HEAD is ${head}: push, or check out the PR head and build again`,
    );
  if (base) {
    try {
      git("rev-parse", "-q", "--verify", `${pull.base.sha}^{commit}`);
    } catch {
      git(
        "fetch",
        "--no-tags",
        `https://github.com/${REPOSITORY}.git`,
        pull.base.sha,
      );
    }
    const expected = git("merge-base", pull.base.sha, head).trim();
    if (expected !== base)
      throw new Error(
        `The PR compares against ${expected} but the artifact was built against ${base}: fetch origin main and build again`,
      );
  }
  return pull;
}

export function publishArtifact(
  number: string,
  name: "Visual Diff" | "code-tour",
  head: string,
  body: string,
  base?: string,
) {
  assertPull(number, head, base);
  const prefix = `${endpoint(number)}/artifacts`;
  const written = artifactSchema.parse(
    gh(
      [
        "--method",
        "PUT",
        `${prefix}/${encodeURIComponent(name)}`,
        "--input",
        "-",
      ],
      JSON.stringify({ type: "embedded_html", commit_oid: head, body }),
    ),
  );
  const readback = z
    .object({ artifact: artifactSchema })
    .parse(gh([`${prefix}/${written.number}`])).artifact;
  if (
    written.name !== name ||
    readback.name !== name ||
    readback.number !== written.number ||
    written.commit_oid !== head ||
    readback.commit_oid !== head ||
    written.body !== body ||
    readback.body !== body
  )
    throw new Error("Artifact readback did not match publication");
  assertPull(number, head, base);
}

export function publishCodeTour(number: string, directory: string) {
  const artifact = z
    .object({
      base: commit,
      baseTip: commit,
      head: commit,
      body: z.string().min(1),
    })
    .parse(
      JSON.parse(
        retainedFile(directory, "code-tour-output.json").toString("utf8"),
      ),
    );
  const expected = git("merge-base", artifact.baseTip, artifact.head).trim();
  if (expected !== artifact.base)
    throw new Error(
      `The artifact records base ${artifact.base} but Git gives ${expected}: build it again`,
    );
  publishArtifact(
    number,
    "code-tour",
    artifact.head,
    artifact.body,
    artifact.base,
  );
}
