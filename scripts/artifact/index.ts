import { buildCodeTour } from "./code-tour-build.ts";
import { publishCodeTour } from "./publish.ts";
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
} else if (kind === "code-tour" && action === "build" && !value) {
  await buildCodeTour(
    ".scratch/artifact/code-tour.json",
    ".scratch/artifact/code-tour-output.json",
  );
} else if (
  kind === "code-tour" &&
  action === "publish" &&
  value &&
  !flags.length
) {
  publishCodeTour(value, ".scratch/artifact");
} else {
  console.error(
    "Usage: pnpm artifact visual-diff capture <before|after> [flags] | visual-diff publish <PR> [flags] | code-tour build | code-tour publish <PR>",
  );
  process.exitCode = 1;
}
