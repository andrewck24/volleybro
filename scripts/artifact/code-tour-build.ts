import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { buildTour } from "./code-tour.ts";
import { git } from "./git-diff.ts";
export async function buildCodeTour(input: string, out: string) {
  const head = git("rev-parse", "HEAD").trim();
  const baseTip = git("rev-parse", "origin/main").trim();
  const base = git("merge-base", baseTip, head).trim();
  const body = await buildTour(
    JSON.parse(readFileSync(input, "utf8")),
    base,
    head,
  );
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify({ base, baseTip, head, body }, null, 2));
  writeFileSync(join(dirname(out), "code-tour.html"), body);
}
