import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

export const SIZES = {
  mobile: { width: 390, height: 844 },
  desktop: { width: 1280, height: 800 },
};

export type SizeName = keyof typeof SIZES;

export const SIZE_NAMES = Object.keys(SIZES) as SizeName[];

type Size = { width: number; height: number };

export type StandardScreen = {
  route: string;
  size?: undefined;
  images: Record<SizeName, string>;
};

export type SizedScreen = { route: string; size: Size; image: string };

export type CaptureRun = {
  commit: string;
  screens: (StandardScreen | SizedScreen)[];
};

export type PullState = { state: string; headSha: string };

export type ScreenPair = { route: string } & (
  | {
      size?: undefined;
      before: Record<SizeName, Buffer>;
      after: Record<SizeName, Buffer>;
    }
  | { size: Size; before: Buffer; after: Buffer }
);

const routesOf = (run: CaptureRun) =>
  JSON.stringify(run.screens.map(({ route }) => route));

const dimensions = ({ width, height }: Size) => `${width}×${height}`;

const isPixelCount = (value: number) => Number.isInteger(value) && value > 0;

const isUsableSize = (size?: Size) =>
  !size || (isPixelCount(size.width) && isPixelCount(size.height));

const describeSize = (size?: Size) =>
  size ? dimensions(size) : "the standard sizes";

function sizeRefusal(before: CaptureRun, after: CaptureRun) {
  for (const [index, { route, size }] of after.screens.entries()) {
    const previous = before.screens[index]!.size;
    if (!isUsableSize(previous) || !isUsableSize(size)) {
      return `screen ${route}: size.width and size.height must be positive integers`;
    }
    for (const custom of [previous, size]) {
      if (
        custom &&
        SIZE_NAMES.some(
          (name) =>
            SIZES[name].width === custom.width &&
            SIZES[name].height === custom.height,
        )
      ) {
        return `screen ${route}: ${dimensions(custom)} is a standard size. Use images.{mobile,desktop}.`;
      }
    }
    if (describeSize(previous) !== describeSize(size)) {
      return `screen ${route}: before is at ${describeSize(previous)}, after at ${describeSize(size)}: give both the same size`;
    }
  }
  return null;
}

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
  const mismatch = sizeRefusal(before, after);
  if (mismatch) return mismatch;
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

export function imageRefusal(pairs: ScreenPair[]): string | null {
  for (const pair of pairs) {
    if (!pair.size) continue;
    const { route, size, before, after } = pair;
    for (const [side, png] of Object.entries({ before, after })) {
      const width = png.readUInt32BE(16);
      const height = png.readUInt32BE(20);
      if (width * size.height !== height * size.width) {
        return `screen ${route}: the ${side} image is ${width}×${height} pixels, not the shape of ${dimensions(size)}`;
      }
    }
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

function renderFrame({
  route,
  name,
  frameAttributes,
  size,
  before,
  after,
  revs,
}: {
  route: string;
  name: string;
  frameAttributes: string;
  size: Size;
  before: Buffer;
  after: Buffer;
  revs: { before: string; after: string };
}) {
  const { width, height } = size;
  const figure = (label: "Before" | "After", rev: string, png: Buffer) =>
    `<figure class="${label.toLowerCase()}">
<figcaption aria-hidden="true"><span class="side">${label} · ${rev}</span><span class="dimensions">${dimensions(size)}</span></figcaption>
<img src="${dataUri(png)}" width="${width}" height="${height}" alt="${label}, ${name}: ${route}" draggable="false">
</figure>`;
  return `<div ${frameAttributes}>
<div class="compare">
${figure("Before", revs.before, before)}
${figure("After", revs.after, after)}
<span class="handle" aria-hidden="true"></span>
</div>
<div class="slider-bar">
<span aria-hidden="true">Before <strong>50%</strong></span>
<input type="range" min="0" max="100" value="50" aria-label="Divider between before and after, ${name}: ${route}">
<span aria-hidden="true">After <strong>50%</strong></span>
</div>
</div>`;
}

function renderScreen(
  pair: ScreenPair,
  revs: { before: string; after: string },
) {
  const route = escapeHtml(pair.route);
  const frames = pair.size
    ? renderFrame({
        route,
        name: dimensions(pair.size),
        frameAttributes: `class="own frame" style="--width: ${pair.size.width}px"`,
        size: pair.size,
        before: pair.before,
        after: pair.after,
        revs,
      })
    : SIZE_NAMES.map((name) =>
        renderFrame({
          route,
          name,
          frameAttributes: `class="${name} frame"`,
          size: SIZES[name],
          before: pair.before[name],
          after: pair.after[name],
          revs,
        }),
      ).join("\n");
  return `<section>
<h2>${route}</h2>
${frames}
</section>`;
}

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
${pairs.map((pair) => renderScreen(pair, revs)).join("\n")}
</article>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
