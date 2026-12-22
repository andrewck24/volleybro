export type CaptureRun = {
  commit: string;
  screens: { route: string; image: string }[];
};

export type PullState = { state: string; headSha: string; baseSha: string };

export type ScreenPair = { route: string; before: Buffer; after: Buffer };

const routesOf = (run: CaptureRun) =>
  JSON.stringify(run.screens.map(({ route }) => route));

export function publishRefusal({
  before,
  after,
  localHead,
  pull,
  isAncestor,
}: {
  before: CaptureRun | null;
  after: CaptureRun | null;
  localHead: string;
  pull: PullState;
  isAncestor: (ancestor: string, descendant: string) => boolean;
}): string | null {
  if (!before) return "no recorded before run: capture with --label before";
  if (!after) return "no recorded after run: capture with --label after";
  if (routesOf(before) !== routesOf(after)) {
    return "the before and after screen lists differ: capture both with the same --screen list";
  }
  if (after.commit !== localHead) {
    return `the after run captured ${after.commit}, not the local HEAD ${localHead}: capture after again`;
  }
  if (pull.state !== "open")
    return `the PR is ${pull.state}: retry with an open PR`;
  if (pull.headSha !== localHead) {
    return `the PR head is ${pull.headSha}, not the local HEAD ${localHead}: push or check out the PR head`;
  }
  if (before.commit === after.commit) {
    return "both runs captured the same commit: capture before again from a shared ancestor of the PR head and base";
  }
  if (
    !isAncestor(before.commit, pull.headSha) ||
    !isAncestor(before.commit, pull.baseSha)
  ) {
    return `could not verify that before commit ${before.commit} is an ancestor of both the PR head and base: fetch their history and capture before again from a shared ancestor`;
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

function renderPair({ route, before, after }: ScreenPair) {
  const name = escapeHtml(route);
  return `<section>
<h2>${name}</h2>
<div class="labels"><span>Before</span><span>After</span></div>
<div class="compare">
<img src="${dataUri(before)}" alt="Before: ${name}">
<img class="after" src="${dataUri(after)}" alt="After: ${name}">
</div>
<input type="range" min="0" max="100" value="50" aria-label="Divider between before and after: ${name}">
</section>`;
}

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
<style>
:root { color-scheme: light dark; }
body { margin: 0 auto; max-width: 390px; padding: 16px; font-family: system-ui, sans-serif; }
h1 { font-size: 1.25rem; }
h2 { font-size: 1rem; overflow-wrap: anywhere; }
code { overflow-wrap: anywhere; }
.view-options label { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-width: 44px; min-height: 44px; padding-inline: 8px; }
.labels { display: flex; justify-content: space-between; }
.compare { position: relative; --split: 50%; }
.compare img { display: block; width: 100%; }
.compare .after { position: absolute; inset: 0; clip-path: inset(0 0 0 var(--split)); }
.compare::after { content: ""; position: absolute; top: 0; bottom: 0; left: var(--split); width: 2px; margin-left: -1px; background: #e0245e; }
input[type="range"] { box-sizing: border-box; width: 100%; min-height: 44px; margin: 0; }
body:has(#side-by-side:checked) { max-width: 796px; }
body:has(#side-by-side:checked) :is(.labels, .compare) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 16px;
}
body:has(#side-by-side:checked) .compare .after { position: static; clip-path: none; }
body:has(#side-by-side:checked) .compare::after,
body:has(#side-by-side:checked) input[type="range"] { display: none; }
</style>
</head>
<body>
<h1>Before and after</h1>
<p>Before <code>${escapeHtml(commits.before)}</code><br>After <code>${escapeHtml(commits.after)}</code></p>
<fieldset class="view-options">
<legend>View</legend>
<label><input type="radio" name="view" checked> Slider</label>
<label><input type="radio" name="view" id="side-by-side"> Side by side</label>
</fieldset>
${pairs.map(renderPair).join("\n")}
<script>
for (const slider of document.querySelectorAll("input[type=range]")) {
  const compare = slider.previousElementSibling;
  const move = () => compare.style.setProperty("--split", slider.value + "%");
  slider.addEventListener("input", move);
  move();
}
</script>
</body>
</html>
`;
}
