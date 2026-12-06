import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  fixture,
  prepareFinalRelease,
  receiptBytes,
} from "./support/release-controls-fixture.ts";

test("pins the contract v4 release state and its source QA, recovery and production QA receipt bytes", async (t) => {
  const f = await fixture(t);
  const { finalState } = await prepareFinalRelease(f);
  assert.equal(
    receiptBytes(await readFile(finalState, "utf8")),
    `{
  "stateVersion": 4,
  "candidateId": "dpl_cand",
  "sha": "<sha1>",
  "controllerSha": "<sha2>",
  "projectId": "test",
  "productionAlias": "app.test",
  "releaseRunId": "9",
  "releaseRunAttempt": "1",
  "releaseMode": "normal",
  "baseline": {
    "deploymentId": "dpl_base",
    "updatedAt": "1",
    "sha": "<sha2>"
  },
  "reviewedSource": {
    "reviewedSha": "<sha3>",
    "releaseSha": "<sha1>",
    "tree": "<sha4>"
  },
  "sourceQA": {
    "sourceSha": "<sha1>",
    "boundRunId": "9",
    "boundRunAttempt": "1",
    "scopes": {
      "unit": {
        "kind": "ci-reuse",
        "scope": "unit",
        "sourceSha": "<sha1>",
        "testedSha": "<sha1>",
        "testedTree": "<sha4>",
        "producerSha": "<sha1>",
        "producerRunId": "77",
        "producerRunAttempt": "1",
        "workflowId": "42",
        "workflowPath": ".github/workflows/ci.yml",
        "workflowBlob": "<sha5>",
        "job": {
          "id": "601",
          "name": "Test",
          "conclusion": "success"
        }
      },
      "integration": {
        "kind": "ci-reuse",
        "scope": "integration",
        "sourceSha": "<sha1>",
        "testedSha": "<sha1>",
        "testedTree": "<sha4>",
        "producerSha": "<sha1>",
        "producerRunId": "77",
        "producerRunAttempt": "1",
        "workflowId": "42",
        "workflowPath": ".github/workflows/ci.yml",
        "workflowBlob": "<sha5>",
        "job": {
          "id": "602",
          "name": "Integration",
          "conclusion": "success"
        }
      }
    }
  },
  "compatibilityTest": null,
  "recoveryEvidence": {
    "schemaVersion": 2,
    "runId": "9",
    "runAttempt": "1",
    "facts": {
      "repository": "owner/repo",
      "release": {
        "runId": "9",
        "runAttempt": "1",
        "controllerSha": "<sha2>",
        "mode": "normal",
        "sourceSha": "<sha1>",
        "sourceTree": "<sha4>"
      },
      "baseline": {
        "deploymentId": "dpl_base",
        "updatedAt": "1",
        "sha": "<sha2>"
      },
      "candidate": {
        "deploymentId": "dpl_cand",
        "sourceSha": "<sha1>",
        "projectId": "test"
      },
      "database": {
        "productionActive": true,
        "policy": "production-contract-unchanged",
        "changedContractPaths": [],
        "unclassifiedPaths": [],
        "integration": {
          "scope": "integration",
          "sourceSha": "<sha1>",
          "testedSha": "<sha1>",
          "testedTree": "<sha4>",
          "producerSha": "<sha1>",
          "producerRunId": "77",
          "producerRunAttempt": "1",
          "workflowId": "42",
          "workflowPath": ".github/workflows/ci.yml",
          "workflowBlob": "<sha5>",
          "job": {
            "id": "602",
            "name": "Integration",
            "conclusion": "success"
          }
        },
        "rollbackAllowed": true
      },
      "ci": {
        "unit": {
          "scope": "unit",
          "sourceSha": "<sha1>",
          "testedSha": "<sha1>",
          "testedTree": "<sha4>",
          "producerSha": "<sha1>",
          "producerRunId": "77",
          "producerRunAttempt": "1",
          "workflowId": "42",
          "workflowPath": ".github/workflows/ci.yml",
          "workflowBlob": "<sha5>",
          "job": {
            "id": "601",
            "name": "Test",
            "conclusion": "success"
          }
        },
        "integration": {
          "scope": "integration",
          "sourceSha": "<sha1>",
          "testedSha": "<sha1>",
          "testedTree": "<sha4>",
          "producerSha": "<sha1>",
          "producerRunId": "77",
          "producerRunAttempt": "1",
          "workflowId": "42",
          "workflowPath": ".github/workflows/ci.yml",
          "workflowBlob": "<sha5>",
          "job": {
            "id": "602",
            "name": "Integration",
            "conclusion": "success"
          }
        }
      }
    },
    "issuedAt": "<issuedAt>",
    "expiresAt": "<expiresAt>"
  },
  "productionQA": {
    "binding": "dpl_cand:<sha1>:app.test",
    "runId": "9",
    "runAttempt": "1",
    "approval": {
      "kind": "human",
      "runId": "9",
      "runAttempt": "1",
      "githubJob": "production-acceptance",
      "jobId": "504",
      "jobName": "Accept production QA",
      "environment": "production-release-review",
      "reviewHistory": [
        {
          "state": "approved",
          "environments": [
            "production-release-review"
          ],
          "user": {
            "login": "qa",
            "id": 402
          }
        }
      ]
    }
  }
}
`,
  );
});
