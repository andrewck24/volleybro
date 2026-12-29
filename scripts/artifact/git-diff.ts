import { execFileSync } from "node:child_process";
import { diffRows } from "./diff-rows.ts";
export const git = (...args: string[]) =>
  execFileSync("git", ["--literal-pathspecs", ...args], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });

type Entry = { status: string; path: string; oldPath: string };
export function changedFiles(base: string, head: string): Entry[] {
  const fields = git(
    "diff",
    "--name-status",
    "-z",
    "-M",
    "-C",
    "--find-copies-harder",
    base,
    head,
    "--",
  ).split("\0");
  fields.pop();
  const entries: Entry[] = [];
  for (let i = 0; i < fields.length;) {
    const status = fields[i++]!;
    const oldPath = fields[i++]!;
    const path = /^[RC]/.test(status) ? fields[i++]! : oldPath;
    if (!path || !oldPath) throw new Error("Invalid Git change index");
    entries.push({ status, path, oldPath });
  }
  return entries;
}

function blob(commit: string, path: string) {
  const entry = git("ls-tree", "-z", commit, "--", path);
  const match = /^(100644|100755) blob ([a-f0-9]{40})\t/.exec(entry);
  if (!match) return null;
  const source = git("cat-file", "blob", match[2]!);
  if (source.includes("\0") || source.includes("\ufffd")) return null;
  const lines = source === "" ? [] : source.replace(/\n$/, "").split("\n");
  return { oid: match[2]!, source, lines };
}

export function comparison(entry: Entry, base: string, head: string) {
  const before = entry.status[0] === "A" ? null : blob(base, entry.oldPath);
  const after = entry.status[0] === "D" ? null : blob(head, entry.path);
  const flags = ["--no-ext-diff", "--no-textconv", "--no-color", "--unified=3"];
  const patch =
    before && after
      ? git("diff", ...flags, before.oid, after.oid)
      : git("diff", ...flags, "--no-renames", base, head, "--", entry.path);
  return { before, after, rows: diffRows(patch) };
}
