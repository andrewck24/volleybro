import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { bundledLanguages, codeToTokens } from "shiki";
import { z } from "zod";
import { REPOSITORY } from "./publish.ts";
import { artifactPage, escapeHtml } from "./shell.ts";

import { changedFiles, comparison } from "./git-diff.ts";
import {
  renderFileTree,
  renderChapterNav,
  treeControls,
} from "./code-tour-navigation.ts";

export const CODE_TOUR_HELP = `Usage: pnpm artifact code-tour build
       pnpm artifact code-tour publish <PR>

build reads .scratch/artifact/code-tour.json, derives the comparison from Git
(merge-base of origin/main and HEAD; fetch first) and writes code-tour.html and
code-tour-output.json beside it. publish uploads that output to the open PR
whose head is local HEAD; it never builds. It verifies the PR, head and
comparison base, then reads the artifact back.

Input (JSON; no other keys; every string non-empty):
  title, summary
  chapters[]          at least one: { title, intro, stops[] }
    stops[]           at least one: { title, detail, path, side,
                        start + end | ranges, annotations? }
      path            changed file (the new path for a rename or copy)
      side            "before" | "after"
      start, end      inclusive line numbers on that side, or instead:
      ranges          [[start, end], ...], two or more, ascending, with at
                      least one omitted line between them
      annotations[]   { range: [start, end], variant, text, outline? }
        variant       "NOTE" | "TIP" | "IMPORTANT" | "WARNING" | "CAUTION"
        outline       true outlines the target rows
  risks[]             strings; may be empty
  omissions[]         { path, reason }; may be empty

Source ranges:
  - Each range includes Git diff rows, and each stop covers a changed line
    on its side. Binary files and symlinks take no stops; omit them.
  - A stop selects at most 200 source lines and shows at most 400 diff rows.
  - No two stops have the same path, side and ranges.
  - Gaps show the omitted range and counts with a permalink, not the source.
  - Annotations target source rows that the stop shows, on its side.
    Outlines may not overlap.
Coverage: every changed path has a stop or an omission, not both.

Rules: reference actual changed lines. Explain every changed path not shown.
No whole source or log dumps, and no credentials. Inspect code-tour.html at
desktop and mobile widths in light and dark. Publish after pushing the exact
reviewed head.`;

const text = z.string().trim().min(1);
const lineNumber = z.number().int().positive().safe();
const rangeSchema = z.tuple([lineNumber, lineNumber]);
const annotationSchema = z
  .object({
    range: rangeSchema,
    variant: z.enum(["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]),
    outline: z.boolean().optional(),
    text,
  })
  .strict();
const stopSchema = z
  .object({
    title: text,
    detail: text,
    path: text,
    side: z.enum(["before", "after"]),
    start: lineNumber.optional(),
    end: lineNumber.optional(),
    ranges: z.array(rangeSchema).min(2).optional(),
    annotations: z.array(annotationSchema).optional(),
  })
  .strict()
  .refine(
    (stop) =>
      stop.ranges
        ? stop.start === undefined && stop.end === undefined
        : stop.start !== undefined && stop.end !== undefined,
    "Supply either start/end or non-contiguous ranges",
  );

type Range = z.infer<typeof rangeSchema>;
type Stop = z.infer<typeof stopSchema>;
type Row = ReturnType<typeof comparison>["rows"][number];

function rangeLabel([start, end]: Range) {
  return start === end ? `L${start}` : `L${start}–L${end}`;
}

function sourceRanges(stop: Stop, length: number) {
  const ranges: Range[] = stop.ranges ?? [[stop.start!, stop.end!]];
  let previous = 0;
  let total = 0;
  for (const [start, end] of ranges) {
    if (end < start || end > length || (previous && start <= previous + 1))
      throw new Error(`Invalid source range: ${stop.path}`);
    total += end - start + 1;
    previous = end;
  }
  if (total > 200) throw new Error(`Invalid source range: ${stop.path}`);
  return ranges;
}

function excerptIndices(rows: Row[], side: Stop["side"], ranges: Range[]) {
  const selected = new Set<number>();
  let hasChanged = false;
  for (const [start, end] of ranges) {
    const matching = rows.flatMap((row, index) => {
      const n = row[side];
      return n !== undefined && n >= start && n <= end ? [index] : [];
    });
    if (!matching.length) throw new Error("Source range has no Git diff rows");
    hasChanged ||= matching.some((index) => rows[index]!.kind !== "context");
    let first = matching[0]!;
    let last = matching.at(-1)!;
    while (
      first > 0 &&
      rows[first - 1]!.hunk === rows[first]!.hunk &&
      rows[first - 1]![side] === undefined
    )
      first--;
    while (
      last + 1 < rows.length &&
      rows[last + 1]!.hunk === rows[last]!.hunk &&
      rows[last + 1]![side] === undefined
    )
      last++;
    for (let index = first; index <= last; index++) selected.add(index);
  }
  if (selected.size > 400) throw new Error("Diff excerpt exceeds 400 rows");
  if (!hasChanged) throw new Error("Stop does not cover a changed line");
  return selected;
}

function annotationTargets(stop: Stop, rows: Row[], selected: Set<number>) {
  const outline = new Map<
    number,
    {
      variant: z.infer<typeof annotationSchema>["variant"];
      start: boolean;
      end: boolean;
    }
  >();
  const notes = new Map<number, z.infer<typeof annotationSchema>[]>();
  const refs = new Map<number, number[]>();
  for (const [i, annotation] of (stop.annotations ?? []).entries()) {
    const [start, end] = annotation.range;
    const indices = [...selected].filter((index) => {
      const n = rows[index]![stop.side];
      return n !== undefined && n >= start && n <= end;
    });
    if (end < start || indices.length !== end - start + 1)
      throw new Error("Annotation must target visible source rows");
    for (const [position, index] of indices.entries()) {
      if (annotation.outline) {
        if (outline.has(index))
          throw new Error("Overlapping annotation outlines");
        outline.set(index, {
          variant: annotation.variant,
          start: indices[position - 1] !== index - 1,
          end: indices[position + 1] !== index + 1,
        });
      }
      refs.set(index, [...(refs.get(index) ?? []), i]);
    }
    const last = indices.at(-1)!;
    notes.set(last, [...(notes.get(last) ?? []), annotation]);
  }
  return { outline, notes, refs };
}

const tourSchema = z
  .object({
    title: text,
    summary: text,
    chapters: z
      .array(
        z
          .object({
            title: text,
            intro: text,
            stops: z.array(stopSchema).min(1),
          })
          .strict(),
      )
      .min(1),
    risks: z.array(text),
    omissions: z.array(z.object({ path: text, reason: text }).strict()),
  })
  .strict();

function language(path: string) {
  const extension = extname(path).slice(1).toLowerCase();
  const languages: Record<string, string> = {
    ts: "typescript",
    tsx: "tsx",
    js: "javascript",
    jsx: "jsx",
    mjs: "javascript",
    cjs: "javascript",
    md: "markdown",
    yml: "yaml",
    sh: "shellscript",
  };
  const lang = languages[extension] ?? extension;
  return lang in bundledLanguages
    ? (lang as keyof typeof bundledLanguages)
    : "text";
}

async function highlight(source: string, path: string) {
  const { tokens } = await codeToTokens(source, {
    lang: language(path),
    themes: { light: "github-light", dark: "github-dark" },
    defaultColor: false,
  });
  return tokens.map((line) =>
    line
      .map((token) => {
        const style = token.htmlStyle;
        const color = (name: string) => {
          const value =
            typeof style === "object" && style !== null
              ? style[name]
              : undefined;
          return typeof value === "string" && /^#[0-9a-f]{6,8}$/i.test(value)
            ? value
            : "inherit";
        };
        return `<span style="--light:${color("--shiki-light")};--dark:${color("--shiki-dark")}">${escapeHtml(token.content)}</span>`;
      })
      .join(""),
  );
}

function link(commit: string, path: string, [start, end]: Range) {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return `https://github.com/${REPOSITORY}/blob/${commit}/${encoded}#L${start}${start === end ? "" : `-L${end}`}`;
}

const css = readFileSync(new URL("./code-tour.css", import.meta.url), "utf8");

export async function buildTour(input: unknown, base: string, head: string) {
  if (!/^[a-f0-9]{40}$/.test(base) || !/^[a-f0-9]{40}$/.test(head))
    throw new Error("Expected full Git commit IDs");
  const tour = tourSchema.parse(input);
  const entries = changedFiles(base, head);
  const changes = new Map(entries.map((entry) => [entry.path, entry]));
  const coverage = new Set<string>();
  const references = new Set<string>();
  const comparisons = new Map<string, ReturnType<typeof comparison>>();
  const getComparison = (path: string) => {
    const entry = changes.get(path);
    if (!entry) throw new Error(`Not a changed path: ${path}`);
    const cached = comparisons.get(path);
    if (cached) return cached;
    const value = comparison(entry, base, head);
    comparisons.set(path, value);
    return value;
  };
  const omissions = new Set<string>();
  for (const omission of tour.omissions) {
    if (!changes.has(omission.path) || omissions.has(omission.path))
      throw new Error("Invalid or duplicate omitted path");
    omissions.add(omission.path);
  }
  const navigation: Parameters<typeof renderChapterNav>[0] = [];
  const fileStops = new Map<string, { id: string; title: string }[]>();
  let chapters = "";
  for (const [i, chapter] of tour.chapters.entries()) {
    const chapterId = `chapter-${i + 1}`;
    const chapterNav = {
      id: chapterId,
      title: chapter.title,
      stops: [] as { id: string; title: string }[],
    };
    navigation.push(chapterNav);
    let stops = "";
    for (const [j, stop] of chapter.stops.entries()) {
      const id = `${chapterId}-stop-${j + 1}`;
      const entry = changes.get(stop.path);
      if (!entry || omissions.has(stop.path))
        throw new Error("Stop must reference a changed, non-omitted path");
      const change = getComparison(stop.path);
      const source = change[stop.side];
      if (!source) throw new Error(`Invalid source range: ${stop.path}`);
      const ranges = sourceRanges(stop, source.lines.length);
      const reference = JSON.stringify([stop.path, stop.side, ranges]);
      if (references.has(reference))
        throw new Error("Duplicate Code Tour stop reference");
      references.add(reference);
      const selected = excerptIndices(change.rows, stop.side, ranges);
      const annotations = annotationTargets(stop, change.rows, selected);
      coverage.add(stop.path);
      const beforeTokens = change.before
        ? await highlight(change.before.source, entry.oldPath)
        : [];
      const afterTokens = change.after
        ? await highlight(change.after.source, entry.path)
        : [];
      const sourcePath = stop.side === "before" ? entry.oldPath : entry.path;
      const sourceCommit = stop.side === "before" ? base : head;
      const sourceLink = (range: Range) =>
        link(sourceCommit, sourcePath, range);
      const indices = [...selected].sort((a, b) => a - b);
      const omission = (range: Range, hidden: Row[]) => {
        const count = range[1] - range[0] + 1;
        const additions = hidden.filter((row) => row.kind === "add").length;
        const deletions = hidden.filter((row) => row.kind === "del").length;
        return `<div class="code-omission"><a href="${sourceLink(range)}">${rangeLabel(range)}</a> · ${count} ${stop.side} source line${count === 1 ? "" : "s"} omitted · +${additions} / −${deletions} hidden diff rows</div>`;
      };
      const outerStart = ranges[0]![0];
      const outerEnd = ranges.at(-1)![1];
      let previousLine = outerStart - 1;
      let previousIndex = indices[0]! - 1;
      const markers = new Map<number, string>();
      for (const [position, index] of indices.entries()) {
        const row = change.rows[index]!;
        const line = row[stop.side];
        if (line === undefined) continue;
        if (line > previousLine + 1) {
          const hidden = change.rows
            .slice(previousIndex + 1, index)
            .filter((_, i) => !selected.has(previousIndex + 1 + i));
          let markerPosition = position;
          while (markerPosition > 0) {
            const prior = change.rows[indices[markerPosition - 1]!]!;
            if (prior[stop.side] !== undefined || prior.hunk !== row.hunk)
              break;
            markerPosition--;
          }
          markers.set(
            indices[markerPosition]!,
            omission([previousLine + 1, line - 1], hidden),
          );
        }
        previousLine = line;
        previousIndex = index;
      }
      let rows = "";
      for (const index of indices) {
        rows += markers.get(index) ?? "";
        const row = change.rows[index]!;
        const side = row.kind === "del" ? "before" : "after";
        const n = row[side]!;
        const original = change[side]?.lines[n - 1];
        if (original !== row.text)
          throw new Error("Diff row disagrees with original Git source");
        const token =
          (side === "before" ? beforeTokens : afterTokens)[n - 1] ??
          escapeHtml(original);
        const outline = annotations.outline.get(index);
        const refs = annotations.refs.get(index);
        const noteId = (i: number) => `${id}-annotation-${i + 1}`;
        rows += `<div class="line ${row.kind}${outline ? ` annotation-outline annotation-${outline.variant.toLowerCase()}${outline.start ? " annotation-outline-start" : ""}${outline.end ? " annotation-outline-end" : ""}` : ""}"${refs ? ` aria-describedby="${refs.map(noteId).join(" ")}"` : ""}><span class="ln">${row.before ?? ""}</span><span class="ln">${row.after ?? ""}</span><span class="mark">${row.kind === "add" ? "+" : row.kind === "del" ? "-" : " "}</span><code>${token}</code></div>`;
        for (const note of annotations.notes.get(index) ?? []) {
          const i = stop.annotations!.indexOf(note);
          rows += `<aside id="${noteId(i)}" class="code-annotation annotation-${note.variant.toLowerCase()}" aria-label="Code annotation"><strong>${note.variant}</strong> · <a href="${sourceLink(note.range)}">${rangeLabel(note.range)}</a><div>${escapeHtml(note.text)}</div></aside>`;
        }
      }
      if (previousLine < outerEnd)
        rows += omission([previousLine + 1, outerEnd], []);
      const sourceLinks = ranges
        .map(
          (range) => `<a href="${sourceLink(range)}">${rangeLabel(range)}</a>`,
        )
        .join(", ");
      const stopLink = { id, title: stop.title };
      chapterNav.stops.push(stopLink);
      fileStops.set(stop.path, [...(fileStops.get(stop.path) ?? []), stopLink]);
      stops += `<section class="stop" id="${id}"><h3>${escapeHtml(stop.title)}</h3><p>${escapeHtml(stop.detail)}</p><span>${escapeHtml(sourcePath)} · ${stop.side} · ${sourceLinks}</span><div class="code" tabindex="0" role="region" aria-label="Diff excerpt"><div class="code-content">${rows}</div></div></section>`;
    }
    chapters += `<section id="${chapterId}"><h2>${escapeHtml(chapter.title)}</h2><p>${escapeHtml(chapter.intro)}</p>${stops}</section>`;
  }
  for (const entry of entries)
    if (!coverage.has(entry.path) && !omissions.has(entry.path))
      throw new Error(`Uncovered changed path: ${entry.path}`);
  const index = renderFileTree(
    entries.map((entry) => {
      const change = getComparison(entry.path);
      const isNonText =
        (!change.before && entry.status[0] !== "A") ||
        (!change.after && entry.status[0] !== "D");
      const counts = isNonText
        ? "non-text"
        : `+${change.rows.filter((row) => row.kind === "add").length} / -${change.rows.filter((row) => row.kind === "del").length}`;
      return { ...entry, counts, stops: fileStops.get(entry.path) ?? [] };
    }),
  );
  const content = `<p>${escapeHtml(tour.summary)}</p>${renderChapterNav(navigation)}
${index}
${chapters}<h2>Risks</h2><ul>${tour.risks.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>
<h2>Omissions</h2><ul>${tour.omissions.map((o) => `<li>${escapeHtml(o.path)} — ${escapeHtml(o.reason)}</li>`).join("")}</ul>`;
  return artifactPage({
    title: tour.title,
    commits: { before: base, after: head },
    css,
    content,
    script: treeControls,
  });
}
