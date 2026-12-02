import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cp,
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import {
  commitFiles,
  git,
  initRepository,
} from "../../test/support/git-fixture.ts";

import {
  asLegacyControllerSource,
  type Workflow,
  type WorkflowStep,
} from "../../test/support/release-controls-fixture.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const entry = "scripts/release-controls.ts";
type Extension = "js" | "ts";
const moduleDir = "scripts/release-controls";
const nodeVersion = (await readFile(path.join(root, ".nvmrc"), "utf8")).trim();
const BARE_DIRECTORY_REASON =
  "The release runs the controller from a bare temp directory with no node_modules and no package.json, and a job that reaches a missing module must fail before production is touched. Controller modules may only use static imports of node: builtins or files inside the module directory.";

const jobs = (
  parseYaml(
    await readFile(
      path.join(root, ".github/workflows/production-release.yml"),
      "utf8",
    ),
  ) as Workflow
).jobs;
const steps = Object.values(jobs).flatMap((job) => job.steps);
const extraction = steps.find((step) => step.id === "controller");
const upload = steps.find(
  (step) =>
    step.uses?.startsWith("actions/upload-artifact") &&
    step.with.name === "trusted-release-controller",
);

const moduleFiles = (await readdir(path.join(root, moduleDir))).map(
  (name) => `${moduleDir}/${name}`,
);

async function controllerFiles(
  marker: string,
  extension: Extension,
  names = [entry, ...moduleFiles],
) {
  const files: Record<string, string> = { ".nvmrc": `${nodeVersion}\n` };
  for (const name of names) {
    const source = await readFile(path.join(root, name), "utf8");
    const contents =
      extension === "js" ? asLegacyControllerSource(source) : source;
    files[name.replace(/\.ts$/, `.${extension}`)] =
      `${contents}// marker: ${marker}\n`;
  }
  return files;
}

async function repository(t: TestContext) {
  const cwd = await mkdtemp(path.join(os.tmpdir(), "release-trust-repo-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  initRepository(cwd);
  return cwd;
}

async function versionMerge(
  t: TestContext,
  extension: Extension,
  trustedNames?: string[],
) {
  const cwd = await repository(t);
  const parentFiles = await controllerFiles("trusted", extension, trustedNames);
  parentFiles[".nvmrc"] = "24.0.0\n";
  const trusted = await commitFiles(cwd, parentFiles, "trusted");
  git(cwd, "checkout", "--quiet", "-b", "candidate");
  git(cwd, "rm", "-rq", "scripts");
  const candidateExtension = extension === "js" ? "ts" : "js";
  await commitFiles(
    cwd,
    await controllerFiles("candidate", candidateExtension),
    "candidate",
  );
  git(cwd, "checkout", "--quiet", "main");
  git(cwd, "merge", "--quiet", "--no-ff", "-m", "merge", "candidate");
  return { cwd, trusted };
}

async function runExtraction(
  t: TestContext,
  cwd: string,
  env: Record<string, string | undefined>,
) {
  const runnerTemp = await mkdtemp(
    path.join(os.tmpdir(), "release-trust-run-"),
  );
  t.after(() => rm(runnerTemp, { recursive: true, force: true }));
  const script = path.join(runnerTemp, "step.sh");
  const output = path.join(runnerTemp, "github-output");
  assert.ok(extraction?.run);
  await writeFile(script, extraction.run);
  await writeFile(output, "");
  const result = spawnSync("bash", ["-e", script], {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      ...env,
      RUNNER_TEMP: runnerTemp,
      GITHUB_OUTPUT: output,
    },
  });
  return { result, runnerTemp, output: await readFile(output, "utf8") };
}

async function assertExtractedMarker(
  runnerTemp: string,
  marker: string,
  extension: Extension,
) {
  const names = [entry, ...moduleFiles].map((name) =>
    name.slice("scripts/".length).replace(/\.ts$/, `.${extension}`),
  );
  const trusted = path.join(runnerTemp, "trusted");
  for (const name of names)
    assert.match(
      await readFile(path.join(trusted, name), "utf8"),
      new RegExp(`// marker: ${marker}\\n$`),
      name,
    );
  assert.equal(
    (await readFile(path.join(trusted, "entry"), "utf8")).trim(),
    names[0],
  );
  assert.equal(
    (await readFile(path.join(trusted, "node-version"), "utf8")).trim(),
    nodeVersion,
  );
}

async function dirtyWorkspace(cwd: string, extension: Extension) {
  const files = await controllerFiles("workspace", extension);
  files[".nvmrc"] = "0.0.0\n";
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(cwd, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  }
}

for (const extension of ["js", "ts"] as const) {
  test(`a push takes the ${extension} controller from the first parent`, async (t) => {
    const { cwd, trusted } = await versionMerge(t, extension);
    await dirtyWorkspace(cwd, extension);
    const { result, runnerTemp, output } = await runExtraction(t, cwd, {
      EVENT_NAME: "push",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(output, new RegExp(`controller_sha=${trusted}\\n`));
    await assertExtractedMarker(runnerTemp, "trusted", extension);
    const summary = path.join(runnerTemp, "summary");
    const trustedEntry = await realpath(
      path.join(runnerTemp, "trusted", `release-controls.${extension}`),
    );
    const smoke = spawnSync(
      process.execPath,
      [trustedEntry, "summarize-smoke"],
      {
        cwd,
        encoding: "utf8",
        env: {
          ...process.env,
          SMOKE_REPORT_FILE: path.join(runnerTemp, "no-report.json"),
          GITHUB_OUTPUT: summary,
        },
      },
    );
    assert.equal(smoke.status, 0, smoke.stderr);
    assert.equal(await readFile(summary, "utf8"), "smoke_results=[]\n");
  });
}

test("a dispatch takes the controller from the dispatched commit", async (t) => {
  const cwd = await repository(t);
  const dispatched = await commitFiles(
    cwd,
    await controllerFiles("dispatched", "js"),
    "dispatched",
  );
  git(cwd, "rm", "-rq", "scripts");
  const following = await commitFiles(
    cwd,
    await controllerFiles("newer", "ts"),
    "newer",
  );
  for (const [sha, extension, marker] of [
    [dispatched, "js", "dispatched"],
    [following, "ts", "newer"],
  ] as const) {
    git(cwd, "checkout", "--quiet", "--detach", sha);
    for (const mode of ["normal-retry", "hotfix"]) {
      const { result, runnerTemp, output } = await runExtraction(t, cwd, {
        EVENT_NAME: "workflow_dispatch",
        DISPATCH_MODE: mode,
      });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(output, `controller_sha=${sha}\nmode=${mode}\n`);
      await assertExtractedMarker(runnerTemp, marker, extension);
    }
  }
  const recover = await runExtraction(t, cwd, {
    EVENT_NAME: "workflow_dispatch",
    DISPATCH_MODE: "recover",
  });
  assert.notEqual(recover.result.status, 0);
  assert.match(recover.result.stderr, /Unsupported release mode/);
});

test("extraction fails the step when the trusted commit lacks the module directory", async (t) => {
  const { cwd } = await versionMerge(t, "js", [entry]);
  const { result } = await runExtraction(t, cwd, { EVENT_NAME: "push" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /missing its module tree/);
});

for (const [label, pin] of [
  ["blank", ""],
  ["floating", "24"],
]) {
  test(`extraction stops before publishing an artifact if the workflow Node pin is ${label}`, async (t) => {
    const cwd = await repository(t);
    const files = await controllerFiles("trusted", "js");
    files[".nvmrc"] = `${pin}\n`;
    await commitFiles(cwd, files, "invalid node pin");
    const { result, runnerTemp, output } = await runExtraction(t, cwd, {
      EVENT_NAME: "workflow_dispatch",
      DISPATCH_MODE: "normal-retry",
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /must pin an exact Node version/);
    assert.equal(output, "");
    assert.ok(!(await readdir(runnerTemp)).includes("trusted"));
  });
}

for (const numberOfEntries of [0, 2]) {
  test(`extraction rejects a trusted tree with ${numberOfEntries} entry points`, async (t) => {
    const cwd = await repository(t);
    const files = await controllerFiles(
      "trusted",
      "js",
      numberOfEntries === 0 ? moduleFiles : undefined,
    );
    if (numberOfEntries === 2)
      Object.assign(files, await controllerFiles("trusted", "ts", [entry]));
    await commitFiles(cwd, files, "trusted");
    const { result, output } = await runExtraction(t, cwd, {
      EVENT_NAME: "workflow_dispatch",
      DISPATCH_MODE: "hotfix",
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /exactly one JS or TS entry/);
    assert.equal(output, "");
  });
}

for (const extension of ["js", "ts"] as const) {
  test(`the uploaded ${extension} controller runs after artifact transfer to a bare runner`, async (t) => {
    const { cwd } = await versionMerge(t, extension);
    const { result, runnerTemp } = await runExtraction(t, cwd, {
      EVENT_NAME: "push",
    });
    assert.equal(result.status, 0, result.stderr);
    const bare = await realpath(
      await mkdtemp(path.join(os.tmpdir(), "release-trust-bare-")),
    );
    t.after(() => rm(bare, { recursive: true, force: true }));
    const runnerPath = (value: string, temp: string) =>
      value.replace("${{ runner.temp }}", temp);
    assert.ok(upload?.with.path);
    const uploaded = runnerPath(upload.with.path, runnerTemp);
    for (const [id, job] of Object.entries(jobs)) {
      if (["authorize", "production-smoke", "recover"].includes(id)) continue;
      const callers = job.steps.flatMap((step, index) =>
        (step.run ?? "")
          .split("\n")
          .filter((line) => line.trimStart().startsWith("node "))
          .map((line) => ({ line, index })),
      );
      const download: WorkflowStep | undefined = job.steps.find(
        (step) =>
          step.uses?.startsWith("actions/download-artifact") &&
          step.with.name === upload.with.name,
      );
      if (!callers.length && !download) continue;
      assert.ok(download && callers.length, id);
      const jobTemp = path.join(bare, id);
      await mkdir(jobTemp);
      assert.ok(download.with.path);
      const target = runnerPath(download.with.path, jobTemp);
      await cp(uploaded, target, { recursive: true });
      const setup = job.steps.find((step) =>
        step.uses?.startsWith("actions/setup-node"),
      );
      assert.ok(setup?.with["node-version-file"], id);
      assert.ok(job.steps.indexOf(download) < job.steps.indexOf(setup), id);
      const versionFile = runnerPath(setup.with["node-version-file"], jobTemp);
      assert.equal(
        `v${(await readFile(versionFile, "utf8")).trim()}`,
        process.version,
        id,
      );
      const output = path.join(jobTemp, "github-output");
      await writeFile(output, "");
      for (const { line, index } of callers) {
        assert.ok(job.steps.indexOf(setup) < index, id);
        const run = spawnSync(
          "bash",
          ["-ec", line.replace(/\S+$/, "summarize-smoke")],
          {
            cwd: bare,
            encoding: "utf8",
            env: {
              ...process.env,
              PATH: `${path.dirname(process.execPath)}:${process.env.PATH}`,
              RUNNER_TEMP: jobTemp,
              SMOKE_REPORT_FILE: path.join(bare, "no-report.json"),
              GITHUB_OUTPUT: output,
            },
          },
        );
        assert.equal(
          run.status,
          0,
          `${id}: ${BARE_DIRECTORY_REASON}\n${run.stderr}`,
        );
      }
      assert.equal(
        await readFile(output, "utf8"),
        "smoke_results=[]\n".repeat(callers.length),
        id,
      );
    }
  });
}

test("release state, receipts and compatibility reports are extracted outside the trusted controller", () => {
  assert.ok(upload);
  const controllerArtifactName = upload.with.name;
  const isDownload = (step: WorkflowStep) =>
    step.uses?.startsWith("actions/download-artifact");
  const isUpload = (step: WorkflowStep) =>
    step.uses?.startsWith("actions/upload-artifact");
  const paths = (name: string) =>
    steps
      .filter((step) => isUpload(step) && step.with.name === name)
      .map((step) => step.with.path!);
  const normalize = (runnerPath: string) =>
    path.posix
      .normalize(runnerPath.replace("${{ runner.temp }}", "/runner-temp"))
      .replace(/\/+$/, "");
  for (const [jobId, { steps: jobSteps }] of Object.entries(jobs)) {
    const downloads = jobSteps.filter(isDownload);
    const controller = downloads.find(
      (step) => step.with.name === controllerArtifactName,
    );
    if (!controller) continue;
    const controllerDirectory = normalize(controller.with.path!);
    for (const { with: artifact } of downloads.filter(
      (step) => step !== controller,
    )) {
      const uploadedPaths = paths(artifact.name!);
      assert.ok(uploadedPaths.length, artifact.name);
      for (const uploadPath of uploadedPaths) {
        assert.match(
          uploadPath,
          /^\$\{\{ runner\.temp \}\}(?:\/[\w.-]+)*\/[\w.-]+\.json$/,
          `${artifact.name} must upload exactly one literal JSON file`,
        );
        const file = path.posix.join(
          normalize(artifact.path!),
          path.posix.basename(uploadPath),
        );
        const relative = path.posix.relative(controllerDirectory, file);
        assert.ok(
          relative.startsWith("../"),
          `${jobId}: ${artifact.name} overlaps controller at ${file}`,
        );
      }
    }
  }

  const { steps: sourceQa } = jobs["source-qa"]!;
  const stateDownload = sourceQa.find(
    (step) => isDownload(step) && step.with.name === "production-release-state",
  );
  assert.ok(stateDownload);
  const stateFile = `${stateDownload.with.path}/release-state.json`;
  for (const step of sourceQa.filter((step) => step.env?.RELEASE_STATE_FILE))
    assert.equal(step.env?.RELEASE_STATE_FILE, stateFile);
  assert.equal(sourceQa.find(isUpload)?.with.path, stateFile);
});

test("controller modules only use static imports the bare directory can resolve", async () => {
  const directory = path.join(root, moduleDir);
  const entryFile = path.join(root, entry);
  for (const name of [entry, ...moduleFiles]) {
    const source = await readFile(path.join(root, name), "utf8");
    const file = path.join(root, name);
    assert.doesNotMatch(
      source,
      /\bimport\s*\(/,
      `${name} uses import(). ${BARE_DIRECTORY_REASON}`,
    );
    const specifiers = [
      ...source.matchAll(
        /^(?:import|export)\b[^;]*?\bfrom\s+["']([^"']+)["']/gm,
      ),
      ...source.matchAll(/^import\s+["']([^"']+)["']/gm),
    ].map((match) => match[1]!);
    for (const specifier of specifiers) {
      if (specifier.startsWith("node:")) continue;
      const target = path.resolve(path.dirname(file), specifier);
      assert.ok(
        specifier.startsWith(".") &&
          target !== entryFile &&
          target.startsWith(`${directory}${path.sep}`),
        `${name} imports ${specifier}. ${BARE_DIRECTORY_REASON}`,
      );
    }
  }
});
