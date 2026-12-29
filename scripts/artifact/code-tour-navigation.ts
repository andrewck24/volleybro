import { escapeHtml } from "./shell.ts";
import type { changedFiles } from "./git-diff.ts";

type StopLink = { id: string; title: string };
type TreeEntry = ReturnType<typeof changedFiles>[number] & {
  counts: string;
  stops: StopLink[];
};
type Folder = { folders: Map<string, Folder>; files: TreeEntry[] };

const folder = (): Folder => ({ folders: new Map(), files: [] });
const ordered = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const basename = (path: string) => path.split("/").at(-1)!;

function renderFile(entry: TreeEntry) {
  const kind = entry.status[0]!;
  const score = /^[RC](\d+)$/.exec(entry.status);
  const status = score ? kind + Number(score[1]) : entry.status;
  const name = escapeHtml(basename(entry.path));
  const first = entry.stops[0];
  const filename = first
    ? `<a href="#${first.id}">${name}</a>`
    : `<span>${name}</span>`;
  const others =
    entry.stops.length > 1
      ? `<ul class="file-stops">${entry.stops.map((stop) => `<li><a href="#${stop.id}">${escapeHtml(stop.title)}</a></li>`).join("")}</ul>`
      : "";
  const from =
    entry.oldPath !== entry.path
      ? `<div class="file-origin">from ${escapeHtml(entry.oldPath)}</div>`
      : "";
  return `<li class="tree-file"><div class="file-line"><div class="file-name">${filename}${from}${others}</div><span class="file-counts">${escapeHtml(entry.counts)}</span><span class="file-status status-${/^[AMDRCT]$/.test(kind) ? kind : "other"}">${escapeHtml(status)}</span></div></li>`;
}

function renderFolder(node: Folder): string {
  const folders = [...node.folders].sort(([a], [b]) => ordered(a, b));
  const files = [...node.files].sort((a, b) => ordered(a.path, b.path));
  return `<ul class="tree-branches">${folders.map(([name, child]) => `<li class="tree-folder"><details open><summary>${escapeHtml(name)}</summary>${renderFolder(child)}</details></li>`).join("")}${files.map(renderFile).join("")}</ul>`;
}

export function renderFileTree(entries: TreeEntry[]) {
  const root = folder();
  for (const entry of entries) {
    let node = root;
    for (const segment of entry.path.split("/").slice(0, -1)) {
      if (!node.folders.has(segment)) node.folders.set(segment, folder());
      node = node.folders.get(segment)!;
    }
    node.files.push(entry);
  }
  return `<section class="index" aria-labelledby="changed-files-title"><div class="tree-heading"><h2 id="changed-files-title">Changed files (${entries.length})</h2><div class="tree-controls"><button type="button" data-tree-open="true">Expand all</button><button type="button" data-tree-open="false">Collapse all</button></div></div>${renderFolder(root)}</section>`;
}

export function renderChapterNav(
  chapters: { id: string; title: string; stops: StopLink[] }[],
) {
  return `<nav class="tour-contents" aria-label="Tour contents"><h2>Contents</h2>${chapters.map((chapter, i) => `<details name="tour-chapter"${i === 0 ? " open" : ""}><summary><span class="chapter-title">${escapeHtml(chapter.title)}</span><span class="chapter-count">${chapter.stops.length} stop${chapter.stops.length === 1 ? "" : "s"}</span></summary><ul>${chapter.stops.map((stop) => `<li><a href="#${stop.id}">${escapeHtml(stop.title)}</a></li>`).join("")}</ul></details>`).join("")}</nav>`;
}

export const treeControls = `document.querySelectorAll(".tree-controls button").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".index .tree-folder details").forEach(folder => {
      folder.open = button.dataset.treeOpen === "true";
    });
  });
});`;
