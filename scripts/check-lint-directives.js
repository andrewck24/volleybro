import { spawnSync } from "node:child_process";
import { relative } from "node:path";
import config from "../.oxlintrc.json" with { type: "json" };

const [mode, ...files] = process.argv.slice(2);
const extensions = ["js", "jsx", "mjs", "cjs", "ts", "tsx", "mts", "cts"];
const includes =
  mode === "--cached"
    ? files.map((file) => `:(literal)${relative(process.cwd(), file)}`)
    : extensions.map((extension) => `:(glob)**/*.${extension}`);
const excludes = config.ignorePatterns.map(
  (pattern) => `:(exclude,glob)${pattern}`,
);
const { error, status } = spawnSync(
  "git",
  [
    "grep",
    ...(mode === "--cached"
      ? ["--cached"]
      : ["--untracked", "--exclude-standard"]),
    "--name-only",
    "-E",
    "oxlint-(disable|enable)",
    "--",
    ...includes,
    ...excludes,
  ],
  { stdio: "inherit" },
);

if (error) throw error;
if (status === 0) {
  console.error("Oxlint disable and enable directives are forbidden.");
  process.exitCode = 1;
} else if (status !== 1) {
  process.exitCode = status ?? 2;
}
