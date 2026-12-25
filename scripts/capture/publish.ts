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
  screens: { route: string; images: Record<SizeName, string> }[];
};

export type PullState = { state: string; headSha: string };

export type ScreenPair = {
  route: string;
  before: Record<SizeName, Buffer>;
  after: Record<SizeName, Buffer>;
};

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
  revs: { before: string; after: string },
) {
  const { width, height } = SIZES[size];
  const figure = (label: "Before" | "After", rev: string, png: Buffer) =>
    `<figure class="${label.toLowerCase()}">
<figcaption aria-hidden="true"><span class="side">${label} · ${rev}</span><span class="dimensions">${dimensions(SIZES[size])}</span></figcaption>
<img src="${dataUri(png)}" width="${width}" height="${height}" alt="${label}, ${size}: ${route}" draggable="false">
</figure>`;
  return `<div class="${size} frame">
<div class="compare">
${figure("Before", revs.before, before[size])}
${figure("After", revs.after, after[size])}
<span class="handle" aria-hidden="true"></span>
</div>
<div class="slider-bar">
<span aria-hidden="true">Before <strong>50%</strong></span>
<input type="range" min="0" max="100" value="50" aria-label="Divider between before and after, ${size}: ${route}">
<span aria-hidden="true">After <strong>50%</strong></span>
</div>
</div>`;
}

const dimensions = ({ width, height }: { width: number; height: number }) =>
  `${width}×${height}`;

const asset = (name: string) =>
  readFileSync(new URL(`./visual-diff/${name}`, import.meta.url), "utf8");

const style = () => `/*\n${asset("LICENSE")}*/\n${asset("page.css")}`;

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
  compare.addEventListener("pointermove", (event) => {
    if (!start || document.getElementById("split").checked || !compare.hasPointerCapture(event.pointerId)) return;
    const x = Math.abs(event.clientX - start.x);
    start.isDragging ||= x >= ${DRAG_SLOP} && x > Math.abs(event.clientY - start.y);
    if (start.isDragging) moveTo(event.clientX);
  });
  slider.addEventListener("input", handleInput);
  handleInput();
}
`;

export function comparisonPage(
  pairs: ScreenPair[],
  commits: { before: string; after: string },
  title: string,
) {
  const heading = escapeHtml(title);
  const short = (commit: string) => escapeHtml(commit.slice(0, 7));
  const revs = { before: short(commits.before), after: short(commits.after) };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${heading}</title>
<style>${style()}</style>
</head>
<body>
<article>
<header>
<h1>${heading}</h1>
<div class="revs" title="Before ${escapeHtml(commits.before)}, after ${escapeHtml(commits.after)}"><span class="rev-before">before@${revs.before}</span><span aria-hidden="true">&larr;</span><span class="rev-after">after@${revs.after}</span></div>
</header>
<div role="toolbar" aria-label="Comparison options">
<fieldset>
<legend>View</legend>
<label><input type="radio" name="view" id="curtain">Curtain</label>
<label><input type="radio" name="view" id="split" checked>Split</label>
</fieldset>
<fieldset>
<legend>Size</legend>
<label><input type="radio" name="size" id="desktop">Desktop · ${dimensions(SIZES.desktop)}</label>
<label><input type="radio" name="size" id="mobile" checked>Mobile · ${dimensions(SIZES.mobile)}</label>
</fieldset>
</div>
${pairs
  .map((pair) => {
    const route = escapeHtml(pair.route);
    return `<section>
<h2>${route}</h2>
${SIZE_NAMES.map((size) => renderSize(route, size, pair, revs)).join("\n")}
</section>`;
  })
  .join("\n")}
</article>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
