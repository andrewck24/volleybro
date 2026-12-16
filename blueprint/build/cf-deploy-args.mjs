import { execFileSync } from "node:child_process";

const FULL_SHA = /^[0-9a-f]{40}$/;

function checkedOutSha() {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return undefined;
  }
}

export function cfDeployArgs(env, gitSha = checkedOutSha) {
  const sha = [env.WORKERS_CI_COMMIT_SHA, gitSha()].find((value) =>
    FULL_SHA.test(value ?? ""),
  );
  return [
    "exec",
    "cf",
    "deploy",
    "--prebuilt",
    "--mode",
    "production",
    ...(sha ? ["--tag", sha, "--message", `source ${sha}`] : []),
  ];
}
