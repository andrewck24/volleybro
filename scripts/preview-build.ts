import { spawnSync } from "node:child_process";

import { previewDecision, type Target } from "./preview-scope.ts";

const SKIP_EXIT_CODE = 10;
const BUILD_EXIT_CODE = 1;

const [target, command] = process.argv.slice(2) as [Target, string?];
const decision = previewDecision(target, process.cwd(), process.env);
console.log(
  `${target} preview: ${decision.build ? "build" : "skip"}, ${decision.reason}`,
);

if (command === undefined) {
  process.exitCode = decision.build ? BUILD_EXIT_CODE : SKIP_EXIT_CODE;
} else if (decision.build) {
  const run = spawnSync(command, { shell: true, stdio: "inherit" });
  process.exitCode = run.status ?? BUILD_EXIT_CODE;
}
