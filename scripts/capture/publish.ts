import { spawnSync } from "node:child_process";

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
) {
  const figure = (label: "Before" | "After", png: Buffer) =>
    `<figure class="${label.toLowerCase()}">
<figcaption>${label}</figcaption>
<img src="${dataUri(png)}" width="${SIZES[size].width}" height="${SIZES[size].height}" alt="${label}, ${size}: ${route}" draggable="false">
</figure>`;
  return `<div class="${size}">
<div class="compare">
${figure("Before", before[size])}
${figure("After", after[size])}
<span class="handle" aria-hidden="true"></span>
</div>
<input type="range" min="0" max="100" value="50" aria-label="Divider between before and after, ${size}: ${route}">
</div>`;
}

function renderPair(pair: ScreenPair) {
  const route = escapeHtml(pair.route);
  return `<section>
<h2>${route}</h2>
${SIZE_NAMES.map((size) => renderSize(route, size, pair)).join("\n")}
</section>`;
}

const radios = (legend: string, name: string, choices: string[]) =>
  `<fieldset>
<legend>${legend}</legend>
${choices
  .map(
    (choice, index) =>
      `<label><input type="radio" name="${name}" id="${choice.toLowerCase()}"${index ? "" : " checked"}> ${choice}</label>`,
  )
  .join("\n")}
</fieldset>`;

const SPLIT_GAP = 16;
const DRAG_SLOP = 8;

const STYLE = `
:root { color-scheme: light dark; --caption: 28px; }
html { scroll-padding-top: 72px; }
body { margin: 0 auto; max-width: ${SIZES.desktop.width}px; padding: 0 16px 16px; font-family: system-ui, sans-serif; background: Canvas; color: CanvasText; }
h1 { font-size: 1.25rem; }
h2 { font-size: 1rem; }
h2, code { overflow-wrap: anywhere; }
[role="toolbar"] { position: sticky; top: 0; z-index: 1; display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; font-size: 0.875rem; padding-block: 8px; background: Canvas; border-bottom: 1px solid GrayText; }
fieldset { display: flex; gap: 4px; margin: 0; padding: 0; border: 0; }
legend { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
label { display: inline-flex; align-items: center; gap: 4px; box-sizing: border-box; min-width: 44px; min-height: 44px; padding-inline: 6px; border: 1px solid GrayText; border-radius: 8px; cursor: pointer; }
input[type="radio"] { margin: 0; }
label:has(:checked) { border: 2px solid Highlight; font-weight: 700; }
label:has(:focus-visible), input[type="range"]:focus-visible { outline: 3px solid Highlight; outline-offset: 2px; }
.mobile, .desktop { margin-inline: auto; }
.mobile { max-width: ${SIZES.mobile.width}px; }
.desktop { display: none; }
body:has(#desktop:checked) .desktop { display: block; }
body:has(#desktop:checked) .mobile { display: none; }
.compare { display: grid; grid-template-columns: minmax(0, 1fr); position: relative; touch-action: pan-y; user-select: none; -webkit-user-select: none; cursor: ew-resize; --split: 50%; }
figure { grid-area: 1 / 1; min-width: 0; margin: 0; }
figcaption { height: var(--caption); font-weight: 600; }
.after figcaption { text-align: right; }
img { display: block; width: 100%; height: auto; -webkit-user-drag: none; }
.after img { clip-path: inset(0 0 0 var(--split)); }
.handle { position: absolute; top: var(--caption); bottom: 0; left: var(--split); width: 2px; margin-left: -1px; background: #e0245e; box-shadow: 0 0 0 1px #fff; pointer-events: none; }
.handle::after { content: "\\2194"; position: absolute; top: 50%; left: 50%; translate: -50% -50%; display: grid; place-items: center; width: 44px; height: 44px; border: 2px solid #fff; border-radius: 50%; background: #e0245e; color: #fff; font-size: 20px; }
input[type="range"] { display: block; box-sizing: border-box; width: 100%; min-height: 44px; margin: 0; }
body:has(#split:checked) .mobile { max-width: ${2 * SIZES.mobile.width + SPLIT_GAP}px; }
body:has(#split:checked) .compare { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: ${SPLIT_GAP}px; touch-action: auto; user-select: auto; -webkit-user-select: auto; cursor: auto; }
body:has(#split:checked) figure { grid-area: auto; }
body:has(#split:checked) figcaption { text-align: left; }
body:has(#split:checked) .after img { clip-path: none; }
body:has(#split:checked) :is(.handle, input[type="range"]) { display: none; }
@media (max-width: 800px) {
  body:has(#split:checked) .desktop .compare { grid-template-columns: minmax(0, 1fr); }
}
html:not(.scripted) .handle::after, html:not(.scripted) input[type="range"] { display: none; }
html:not(.scripted) .compare { cursor: auto; }
`;

const SCRIPT = `
document.documentElement.classList.add("scripted");
for (const compare of document.querySelectorAll(".compare")) {
  const slider = compare.nextElementSibling;
  const handleInput = () => compare.style.setProperty("--split", slider.value + "%");
  const moveTo = (clientX) => {
    const { left, width } = compare.getBoundingClientRect();
    slider.value = Math.round(((clientX - left) / width) * 100);
    handleInput();
  };
  let start;
  compare.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || document.getElementById("split").checked) return;
    compare.setPointerCapture(event.pointerId);
    start = { x: event.clientX, y: event.clientY, dragging: event.pointerType === "mouse" };
    if (start.dragging) moveTo(event.clientX);
  });
  const handlePointer = (event) => {
    if (!start || document.getElementById("split").checked || !compare.hasPointerCapture(event.pointerId)) return;
    const x = Math.abs(event.clientX - start.x);
    const y = Math.abs(event.clientY - start.y);
    const isTap = event.type === "pointerup" && x < ${DRAG_SLOP} && y < ${DRAG_SLOP};
    start.dragging ||= x >= ${DRAG_SLOP} && x > y;
    if (start.dragging || isTap) moveTo(event.clientX);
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
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Before and after</title>
<style>${STYLE}</style>
</head>
<body>
<h1>Before and after</h1>
<p>Before <code>${escapeHtml(commits.before)}</code><br>After <code>${escapeHtml(commits.after)}</code></p>
<div role="toolbar" aria-label="Comparison options">
${radios("View", "view", ["Curtain", "Split"])}
${radios("Size", "size", ["Mobile", "Desktop"])}
</div>
${pairs.map(renderPair).join("\n")}
<script>${SCRIPT}</script>
</body>
</html>
`;
}
