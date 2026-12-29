import { visualDiff } from "../capture/index.ts";

const [kind, action, value, ...flags] = process.argv.slice(2);
if (
  kind === "visual-diff" &&
  action === "capture" &&
  (value === "before" || value === "after")
) {
  await visualDiff(["--label", value, ...flags]);
} else if (kind === "visual-diff" && action === "publish" && value) {
  await visualDiff(["--publish", value, ...flags]);
} else {
  console.error(
    "Usage: pnpm artifact visual-diff capture <before|after> [flags] | visual-diff publish <PR> [flags]",
  );
  process.exitCode = 1;
}
