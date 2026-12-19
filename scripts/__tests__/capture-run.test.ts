import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { CaptureRun } from "../capture/publish.ts";
import { recordCaptureRun, runFile } from "../capture/run.ts";

test("captured pixels stay paired with their manifest across a failed write and retry", (t) => {
  const root = mkdtempSync(join(tmpdir(), "capture-run-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const out = join(root, "out");
  const firstStage = join(root, "first");
  const nextStage = join(root, "next");
  mkdirSync(firstStage);
  mkdirSync(nextStage);
  const first = {
    commit: "first",
    screens: [{ route: "/", image: "01-after.png" }],
  };
  const next = {
    commit: "next",
    screens: [...first.screens, { route: "/team", image: "02-after.png" }],
  };
  const readRun = (): CaptureRun =>
    JSON.parse(readFileSync(runFile(out, "after"), "utf8"));
  const pixels = ({ image }: CaptureRun["screens"][number]) =>
    readFileSync(join(out, image), "utf8");

  writeFileSync(join(firstStage, "01-after.png"), "first pixels");
  recordCaptureRun(out, "after", firstStage, first);
  const previous = readRun();
  assert.equal(previous.commit, "first");
  assert.deepEqual(previous.screens.map(pixels), ["first pixels"]);

  writeFileSync(join(nextStage, "01-after.png"), "next pixels");
  assert.throws(() => recordCaptureRun(out, "after", nextStage, next), {
    code: "ENOENT",
  });
  assert.deepEqual(readRun(), previous);
  assert.deepEqual(previous.screens.map(pixels), ["first pixels"]);

  writeFileSync(join(nextStage, "02-after.png"), "next team pixels");
  recordCaptureRun(out, "after", nextStage, next);
  const current = readRun();
  assert.equal(current.commit, "next");
  assert.deepEqual(current.screens.map(pixels), [
    "next pixels",
    "next team pixels",
  ]);
  assert.deepEqual(previous.screens.map(pixels), ["first pixels"]);
});
