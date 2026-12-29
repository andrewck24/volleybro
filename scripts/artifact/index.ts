import { parseArgs } from "node:util";
import { buildCodeTour } from "./code-tour-build.ts";
import { CODE_TOUR_HELP } from "./code-tour.ts";
import { publishCodeTour } from "./publish.ts";
import { visualDiff } from "../capture/index.ts";

const [kind, action, value, ...flags] = process.argv.slice(2);
const isHelp = (arg?: string) => arg === "--help" || arg === "-h";

if (
  kind === "code-tour" &&
  (isHelp(action) || (action === "build" && isHelp(value)))
) {
  console.log(CODE_TOUR_HELP);
} else if (
  kind === "visual-diff" &&
  action === "capture" &&
  (value === "before" || value === "after")
) {
  parseArgs({
    args: flags,
    options: {
      game: { type: "string" },
      screen: { type: "string", multiple: true },
      set: { type: "string" },
      out: { type: "string" },
      "storage-state": { type: "string" },
      help: { type: "boolean", short: "h" },
    },
    strict: true,
    allowPositionals: false,
  });
  await visualDiff(["--label", value, ...flags]);
} else if (kind === "visual-diff" && action === "publish" && value) {
  parseArgs({
    args: flags,
    options: { out: { type: "string" } },
    strict: true,
    allowPositionals: false,
  });
  await visualDiff(["--publish", value, ...flags]);
} else if (kind === "code-tour" && action === "build" && !value) {
  try {
    await buildCodeTour(
      ".scratch/artifact/code-tour.json",
      ".scratch/artifact/code-tour-output.json",
    );
  } catch (error) {
    console.error((error as Error).message);
    console.error("Input format: pnpm artifact code-tour build --help");
    process.exitCode = 1;
  }
} else if (
  kind === "code-tour" &&
  action === "publish" &&
  value &&
  !flags.length
) {
  publishCodeTour(value, ".scratch/artifact");
} else {
  console.error(
    "Usage: pnpm artifact visual-diff capture <before|after> [flags] | visual-diff publish <PR> [flags] | code-tour build | code-tour publish <PR> | code-tour --help",
  );
  process.exitCode = 1;
}
