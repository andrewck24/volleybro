import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";
import type { CaptureRun } from "./publish.ts";

export const runFile = (outDir: string, label: string) =>
  join(outDir, `${label}.json`);

export function recordCaptureRun(
  outDir: string,
  label: string,
  imageDir: string,
  run: CaptureRun,
) {
  mkdirSync(outDir, { recursive: true });
  const capturedDir = mkdtempSync(join(outDir, `${label}-`));
  const manifest = join(capturedDir, "run.json");
  const screens = run.screens.map(({ route, image }) => ({
    route,
    image: relative(outDir, join(capturedDir, image)),
  }));
  try {
    for (const { image } of run.screens) {
      copyFileSync(join(imageDir, image), join(capturedDir, image));
    }
    writeFileSync(
      manifest,
      JSON.stringify({ commit: run.commit, screens }, null, 2),
    );
    renameSync(manifest, runFile(outDir, label));
  } catch (error) {
    rmSync(capturedDir, { recursive: true, force: true });
    throw error;
  }
  for (const { image } of screens) console.log(join(outDir, image));
}
