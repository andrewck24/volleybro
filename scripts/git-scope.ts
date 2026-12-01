import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const GIT_OUTPUT_LIMIT = 64 * 1024 * 1024;

export async function git(root: string, args: string[]): Promise<string> {
  return (
    await execFileAsync("git", args, {
      cwd: root,
      maxBuffer: GIT_OUTPUT_LIMIT,
    })
  ).stdout.trim();
}

async function orNull<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch {
    return null;
  }
}

export async function resolveScopeBase(root: string): Promise<string> {
  const remoteDefault = await orNull(() =>
    git(root, ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"]),
  );
  for (const ref of [remoteDefault, "origin/main", "main"]) {
    if (!ref) continue;
    if (await orNull(() => git(root, ["rev-parse", "--verify", ref]))) {
      return ref;
    }
  }
  return "main";
}
