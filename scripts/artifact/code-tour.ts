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

export function located<T>(place: string, work: () => T): T {
  try {
    return work();
  } catch (error) {
    throw new Error(`${place}: ${(error as Error).message}`, { cause: error });
  }
}

const rangesOf = (stop: Stop): Range[] =>
  stop.ranges ?? [[stop.start!, stop.end!]];

const otherSide = (side: Stop["side"]): Stop["side"] =>
  side === "before" ? "after" : "before";

const SHOWN_RUNS = 8;

function lineRuns(lines: number[]) {
  const runs: Range[] = [];
  for (const line of lines) {
    const last = runs.at(-1);
    if (last && line === last[1] + 1) last[1] = line;
    else runs.push([line, line]);
  }
  const shown = runs.slice(0, SHOWN_RUNS).map(rangeLabel).join(", ");
  const hidden = runs.length - SHOWN_RUNS;
  return hidden > 0 ? `${shown} and ${hidden} more` : shown;
}

function linesOn(rows: Row[], side: Stop["side"]) {
  return rows.flatMap((row) => row[side] ?? []);
}

function changesHint(rows: Row[], side: Stop["side"]) {
  const changed = rows.filter((row) => row.kind !== "context");
  for (const candidate of [side, otherSide(side)]) {
    const lines = linesOn(changed, candidate);
    if (lines.length)
      return `changed lines on the ${candidate} side: ${lineRuns(lines)}`;
  }
  return "the file has no changed lines to show: use an omission";
}

function sourceRanges(stop: Stop, length: number) {
  const ranges = rangesOf(stop);
  let previous = 0;
  let total = 0;
  for (const [start, end] of ranges) {
    const label = `range [${start}, ${end}]`;
    if (end < start) throw new Error(`${label} ends before it starts`);
    if (end > length)
      throw new Error(
        `${label} passes the end of the file: it has ${length} lines on the ${stop.side} side`,
      );
    if (previous && start <= previous + 1)
      throw new Error(
        `${label} must start after line ${previous + 1}: ranges ascend with an omitted line between them`,
      );
    total += end - start + 1;
    previous = end;
  }
  if (total > 200)
    throw new Error(`${total} source lines selected; the limit is 200`);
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
    if (!matching.length)
      throw new Error(
        `no Git diff rows in ${rangeLabel([start, end])}; ${changesHint(rows, side)}`,
      );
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
  if (selected.size > 400)
    throw new Error(`excerpt has ${selected.size} diff rows; the limit is 400`);
  if (!hasChanged)
    throw new Error(`no changed line covered; ${changesHint(rows, side)}`);
  return selected;
}

function annotationTargets(
  stop: Stop,
  rows: Row[],
  selected: Set<number>,
  place: string,
) {
  const outline = new Map<
    number,
    {
      variant: z.infer<typeof annotationSchema>["variant"];
      annotation: number;
      start: boolean;
      end: boolean;
    }
  >();
  const notes = new Map<number, z.infer<typeof annotationSchema>[]>();
  const refs = new Map<number, number[]>();
  for (const [i, annotation] of (stop.annotations ?? []).entries()) {
    const [start, end] = annotation.range;
    const label = `(${stop.path}, ${stop.side}, ${rangeLabel(annotation.range)})`;
    located(`${place}.annotations[${i}] ${label}`, () => {
      const indices = [...selected].filter((index) => {
        const n = rows[index]![stop.side];
        return n !== undefined && n >= start && n <= end;
      });
      if (end < start) throw new Error("the range ends before it starts");
      if (indices.length !== end - start + 1) {
        const visible = linesOn(
          [...selected].sort((a, b) => a - b).map((index) => rows[index]!),
          stop.side,
        );
        throw new Error(
          `the stop does not show all these lines; visible ${stop.side} lines: ${lineRuns(visible)}`,
        );
      }
      for (const [position, index] of indices.entries()) {
        if (annotation.outline) {
          const taken = outline.get(index);
          if (taken)
            throw new Error(
              `outline overlaps annotations[${taken.annotation}] at L${rows[index]![stop.side]}`,
            );
          outline.set(index, {
            variant: annotation.variant,
            annotation: i,
            start: indices[position - 1] !== index - 1,
            end: indices[position + 1] !== index + 1,
          });
        }
        refs.set(index, [...(refs.get(index) ?? []), i]);
      }
      const last = indices.at(-1)!;
      notes.set(last, [...(notes.get(last) ?? []), annotation]);
    });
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
  const references = new Map<string, string>();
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
  const unchangedPath = (path: string) => {
    const renamed = entries.find(
      (entry) => entry.status[0] === "R" && entry.oldPath === path,
    );
    return new Error(
      renamed
        ? `this file was renamed to ${renamed.path}: use the new path`
        : "this path did not change",
    );
  };
  const omissions = new Map<string, number>();
  for (const [i, { path }] of tour.omissions.entries()) {
    located(`omissions[${i}] (${path})`, () => {
      if (!changes.has(path)) throw unchangedPath(path);
      const first = omissions.get(path);
      if (first !== undefined)
        throw new Error(`already listed in omissions[${first}]`);
      omissions.set(path, i);
    });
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
      const place = `chapters[${i}].stops[${j}]`;
      const label = `(${stop.path}, ${stop.side}, ${rangesOf(stop).map(rangeLabel).join(", ")})`;
      const { change, ranges, selected } = located(`${place} ${label}`, () => {
        if (!changes.has(stop.path)) throw unchangedPath(stop.path);
        const omitted = omissions.get(stop.path);
        if (omitted !== undefined)
          throw new Error(
            `this path is also omissions[${omitted}]: keep the stop or the omission`,
          );
        const change = getComparison(stop.path);
        const source = change[stop.side];
        if (!source)
          throw new Error(
            change[otherSide(stop.side)]
              ? `no ${stop.side} source: use side "${otherSide(stop.side)}"`
              : "no source to show: a binary file or symlink takes an omission",
          );
        const ranges = sourceRanges(stop, source.lines.length);
        const reference = JSON.stringify([stop.path, stop.side, ranges]);
        const first = references.get(reference);
        if (first) throw new Error(`same path, side and ranges as ${first}`);
        references.set(reference, place);
        const selected = excerptIndices(change.rows, stop.side, ranges);
        return { change, ranges, selected };
      });
      const entry = changes.get(stop.path)!;
      const annotations = annotationTargets(stop, change.rows, selected, place);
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
  const uncovered = entries
    .map((entry) => entry.path)
    .filter((path) => !coverage.has(path) && !omissions.has(path));
  if (uncovered.length)
    throw new Error(
      `Uncovered changed paths (add a stop or an omission for each): ${uncovered.join(", ")}`,
    );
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
