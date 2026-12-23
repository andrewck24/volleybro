import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

export const SIZES = {
  mobile: { width: 390, height: 844 },
  desktop: { width: 1280, height: 800 },
};

export type SizeName = keyof typeof SIZES;

export const SIZE_NAMES = Object.keys(SIZES) as SizeName[];

export type CaptureRun = {
  commit: string;
  sizes: Record<SizeName, { width: number; height: number }>;
  screens: { route: string; images: Record<SizeName, string> }[];
};

export type PullState = { state: string; headSha: string };

export type ScreenPair = {
  route: string;
  before: Record<SizeName, Buffer>;
  after: Record<SizeName, Buffer>;
};

const PAGE_BUDGET_BYTES = 25 * 1024 * 1024;

export function pageSizeRefusal(page: string): string | null {
  const bytes = Buffer.byteLength(page);
  if (bytes <= PAGE_BUDGET_BYTES) return null;
  const mib = (count: number) => `${(count / 1024 / 1024).toFixed(1)} MiB`;
  return `the page is ${mib(bytes)}, over this repository's ${mib(PAGE_BUDGET_BYTES)} budget: capture before and after again with fewer --screen`;
}

const hasEverySize = ({ sizes, screens }: CaptureRun) =>
  SIZE_NAMES.every(
    (size) => sizes?.[size] && screens.every(({ images }) => images?.[size]),
  );

const routesOf = (run: CaptureRun) =>
  JSON.stringify(run.screens.map(({ route }) => route));

export function publishRefusal({
  before,
  after,
  localHead,
  pull,
}: {
  before: CaptureRun | null;
  after: CaptureRun | null;
  localHead: string;
  pull: PullState;
}): string | null {
  if (!before) return "no recorded before run: capture with --label before";
  if (!after) return "no recorded after run: capture with --label after";
  for (const [label, run] of Object.entries({ before, after })) {
    if (!hasEverySize(run)) {
      return `the ${label} run lacks a mobile or desktop capture: capture with --label ${label} again`;
    }
  }
  if (
    SIZE_NAMES.some(
      (size) =>
        before.sizes[size].width !== after.sizes[size].width ||
        before.sizes[size].height !== after.sizes[size].height,
    )
  ) {
    return "the before and after sizes differ: capture both again with the same checkout of the capture script";
  }
  if (routesOf(before) !== routesOf(after)) {
    return "the before and after screen lists differ: capture both with the same --screen list";
  }
  if (after.commit !== localHead) {
    return `the after run captured ${after.commit}, not the local HEAD ${localHead}: capture after again`;
  }
  if (pull.state !== "open") return `the PR is ${pull.state}, not open`;
  if (pull.headSha !== localHead) {
    return `the PR head is ${pull.headSha}, not the local HEAD ${localHead}: push or check out the PR head`;
  }
  const ancestry = spawnSync(
    "git",
    ["merge-base", "--is-ancestor", "--", before.commit, "origin/main"],
    { stdio: "ignore" },
  );
  if (ancestry.status !== 0) {
    return `before commit ${before.commit} is not in origin/main history: run git fetch origin main and retry, or capture before again on main`;
  }
  return null;
}

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (character) => HTML_ESCAPES[character] ?? character);

const dataUri = (png: Buffer) =>
  `data:image/png;base64,${png.toString("base64")}`;

function renderSize(
  route: string,
  size: SizeName,
  { before, after }: ScreenPair,
  revs: Record<"Before" | "After", string>,
) {
  const { width, height } = SIZES[size];
  const figure = (label: "Before" | "After", png: Buffer) =>
    `<figure class="${label.toLowerCase()}">
<figcaption aria-hidden="true"><span class="side">${label} · ${revs[label]}</span><span>${width}×${height}</span></figcaption>
<img src="${dataUri(png)}" width="${width}" height="${height}" alt="${label}, ${size}: ${route}" draggable="false">
</figure>`;
  return `<div class="${size}">
<div class="frame">
<div class="caption-bar" aria-hidden="true"><span class="side cap-before">Before · ${revs.Before}</span><span class="cap-size">${width}×${height}</span><span class="side cap-after">After · ${revs.After}</span></div>
<div class="compare">
${figure("Before", before[size])}
${figure("After", after[size])}
<span class="handle" aria-hidden="true"></span>
</div>
<div class="slider-bar">
<span aria-hidden="true">Before <strong>50%</strong></span>
<input type="range" min="0" max="100" value="50" aria-label="Divider between before and after, ${size}: ${route}">
<span aria-hidden="true">After <strong>50%</strong></span>
</div>
</div>
</div>`;
}

function renderPair(
  pair: ScreenPair,
  revs: Record<"Before" | "After", string>,
) {
  const route = escapeHtml(pair.route);
  return `<section>
<h2>${route}</h2>
${SIZE_NAMES.map((size) => renderSize(route, size, pair, revs)).join("\n")}
</section>`;
}

const radios = (
  legend: string,
  name: string,
  choices: { id: string; text: string; isChecked?: boolean }[],
) =>
  `<fieldset>
<legend>${legend}</legend>
${choices
  .map(
    ({ id, text, isChecked }) =>
      `<label><input type="radio" name="${name}" id="${id}"${isChecked ? " checked" : ""}>${text}</label>`,
  )
  .join("\n")}
</fieldset>`;

const sizeChoice = (size: SizeName, text: string) => ({
  id: size,
  text: `${text} · ${SIZES[size].width}×${SIZES[size].height}`,
  isChecked: size === "mobile",
});

const asset = (name: string) =>
  readFileSync(new URL(`./visual-diff/${name}`, import.meta.url), "utf8");

const style = () =>
  `/*\n${asset("LICENSE")}*/\n:root { --mobile-width: ${SIZES.mobile.width}px; }\n${asset("page.css")}`;

const DRAG_SLOP = 8;

const SCRIPT = `
document.documentElement.classList.add("scripted");
for (const compare of document.querySelectorAll(".compare")) {
  const bar = compare.nextElementSibling;
  const slider = bar.querySelector("input");
  const [beforeShare, afterShare] = bar.querySelectorAll("strong");
  const handleInput = () => {
    compare.style.setProperty("--split", slider.value + "%");
    beforeShare.textContent = slider.value + "%";
    afterShare.textContent = 100 - slider.value + "%";
  };
  const moveTo = (clientX) => {
    const { left, width } = compare.getBoundingClientRect();
    slider.value = Math.round(((clientX - left) / width) * 100);
    handleInput();
  };
  let start;
  compare.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || document.getElementById("split").checked) return;
    compare.setPointerCapture(event.pointerId);
    start = { x: event.clientX, y: event.clientY, isDragging: event.pointerType === "mouse" };
    if (start.isDragging) moveTo(event.clientX);
  });
  const handlePointer = (event) => {
    if (!start || document.getElementById("split").checked || !compare.hasPointerCapture(event.pointerId)) return;
    const x = Math.abs(event.clientX - start.x);
    const y = Math.abs(event.clientY - start.y);
    const isTap = event.type === "pointerup" && x < ${DRAG_SLOP} && y < ${DRAG_SLOP};
    start.isDragging ||= x >= ${DRAG_SLOP} && x > y;
    if (start.isDragging || isTap) moveTo(event.clientX);
  };
  compare.addEventListener("pointermove", handlePointer);
  compare.addEventListener("pointerup", handlePointer);
  slider.addEventListener("input", handleInput);
  handleInput();
}
`;

export function comparisonPage(
  pairs: ScreenPair[],
  commits: { before: string; after: string },
) {
  const short = (commit: string) => escapeHtml(commit.slice(0, 7));
  const revs = { Before: short(commits.before), After: short(commits.after) };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Before and after</title>
<style>${style()}</style>
</head>
<body>
<article>
<header>
<h1>Before and after</h1>
<div class="revs" title="Before ${escapeHtml(commits.before)}, after ${escapeHtml(commits.after)}"><span class="cap-before">before@${revs.Before}</span><span aria-hidden="true">&larr;</span><span class="cap-after">after@${revs.After}</span></div>
</header>
<div role="toolbar" aria-label="Comparison options">
${radios("View", "view", [
  { id: "curtain", text: "Curtain", isChecked: true },
  { id: "split", text: "Split" },
])}
${radios("Size", "size", [sizeChoice("desktop", "Desktop"), sizeChoice("mobile", "Mobile")])}
</div>
${pairs.map((pair) => renderPair(pair, revs)).join("\n")}
</article>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
