#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import {
  authorize,
  authorizeHotfix,
  authorizeRetry,
  validateOpenVersionPr,
} from "./release-controls/authorize.ts";
import { fail } from "./release-controls/core.ts";
import { finalize, prepareMergeBack } from "./release-controls/finalize.ts";
import {
  classifySmoke,
  promote,
  recordProductionQA,
  recordSmokeAcceptance,
  summarizeSmoke,
} from "./release-controls/promote.ts";
import { recordSourceQA, stage } from "./release-controls/stage.ts";

const actions: Record<string, () => Promise<void>> = {
  authorize,
  "authorize-retry": authorizeRetry,
  "authorize-hotfix": authorizeHotfix,
  "validate-version-pr": validateOpenVersionPr,
  stage,
  "record-source-qa": recordSourceQA,
  promote,
  "summarize-smoke": summarizeSmoke,
  "classify-smoke": classifySmoke,
  "record-smoke-acceptance": recordSmokeAcceptance,
  "record-production-qa": recordProductionQA,
  finalize,
  "merge-back": prepareMergeBack,
};
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const action = actions[process.argv[2]!];
    if (!action)
      fail(
        `Usage: node scripts/release-controls.ts ${Object.keys(actions).join("|")}`,
      );
    await action();
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    process.exitCode = 1;
  }
}
