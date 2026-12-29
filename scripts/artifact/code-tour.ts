import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { bundledLanguages, codeToTokens } from "shiki";
import { z } from "zod";
import { artifactPage, escapeHtml } from "./shell.ts";

import { changedFiles, comparison } from "./git-diff.ts";

const text = z.string().trim().min(1);
const stopSchema = z
  .object({
    title: text,
    detail: text,
    path: text,
    side: z.enum(["before", "after"]),
    start: z.number().int().positive(),
    end: z.number().int().positive(),
  })
  .strict();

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

function link(commit: string, path: string, line: number) {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return `https://github.com/andrewck24/volleybro/blob/${commit}/${encoded}#L${line}`;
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
  let nav = "";
  let chapters = "";
  for (const [i, chapter] of tour.chapters.entries()) {
    const chapterId = `chapter-${i + 1}`;
    nav += `<a href="#${chapterId}">${escapeHtml(chapter.title)}</a>`;
    let stops = "";
    for (const [j, stop] of chapter.stops.entries()) {
      const id = `${chapterId}-stop-${j + 1}`;
      const reference = JSON.stringify([
        stop.path,
        stop.side,
        stop.start,
        stop.end,
      ]);
      if (references.has(reference))
        throw new Error("Duplicate Code Tour stop reference");
      references.add(reference);
      const entry = changes.get(stop.path);
      if (!entry || omissions.has(stop.path))
        throw new Error("Stop must reference a changed, non-omitted path");
      const change = getComparison(stop.path);
      const source = change[stop.side];
      if (
        !source ||
        stop.end < stop.start ||
        stop.end > source.lines.length ||
        stop.end - stop.start >= 200
      )
        throw new Error(`Invalid source range: ${stop.path}`);
      const matching = change.rows
        .map((row, index) => ({ row, index }))
        .filter(({ row }) => {
          const n = row[stop.side];
          return n !== undefined && n >= stop.start && n <= stop.end;
        });
      if (!matching.some(({ row }) => row.kind !== "context"))
        throw new Error(`Stop does not cover a changed line: ${stop.path}`);
      coverage.add(stop.path);
      const beforeTokens = change.before
        ? await highlight(change.before.source, entry.oldPath)
        : [];
      const afterTokens = change.after
        ? await highlight(change.after.source, entry.path)
        : [];
      let first = matching[0]!.index;
      let last = matching.at(-1)!.index;
      while (
        first > 0 &&
        change.rows[first - 1]!.hunk === change.rows[first]!.hunk &&
        change.rows[first - 1]![stop.side] === undefined
      )
        first--;
      while (
        last + 1 < change.rows.length &&
        change.rows[last + 1]!.hunk === change.rows[last]!.hunk &&
        change.rows[last + 1]![stop.side] === undefined
      )
        last++;
      if (last - first >= 400) throw new Error("Diff excerpt exceeds 400 rows");
      const rows = change.rows
        .slice(first, last + 1)
        .map((row) => {
          const side = row.kind === "del" ? "before" : "after";
          const n = row[side]!;
          const original = change[side]?.lines[n - 1];
          if (original !== row.text)
            throw new Error("Diff row disagrees with original Git source");
          const token =
            (side === "before" ? beforeTokens : afterTokens)[n - 1] ??
            escapeHtml(original);
          return `<div class="line ${row.kind}"><span class="ln">${row.before ?? ""}</span><span class="ln">${row.after ?? ""}</span><span class="mark">${row.kind === "add" ? "+" : row.kind === "del" ? "-" : " "}</span><code>${token}</code></div>`;
        })
        .join("");
      const sourcePath = stop.side === "before" ? entry.oldPath : entry.path;
      nav += `<a class="sub" href="#${id}">${escapeHtml(stop.title)}</a>`;
      stops += `<section class="stop" id="${id}"><h3>${escapeHtml(stop.title)}</h3><p>${escapeHtml(stop.detail)}</p><a href="${link(stop.side === "before" ? base : head, sourcePath, stop.start)}">${escapeHtml(sourcePath)}:${stop.start}–${stop.end}</a><div class="code" tabindex="0" role="region" aria-label="Diff excerpt">${rows}</div></section>`;
    }
    chapters += `<section id="${chapterId}"><h2>${escapeHtml(chapter.title)}</h2><p>${escapeHtml(chapter.intro)}</p>${stops}</section>`;
  }
  for (const entry of entries)
    if (!coverage.has(entry.path) && !omissions.has(entry.path))
      throw new Error(`Uncovered changed path: ${entry.path}`);
  const index = entries
    .map((entry) => {
      const change = getComparison(entry.path);
      const rows = change.rows;
      const nonText =
        (!change.before && entry.status[0] !== "A") ||
        (!change.after && entry.status[0] !== "D");
      const counts = nonText
        ? "non-text"
        : `+${rows.filter((row) => row.kind === "add").length} / -${rows.filter((row) => row.kind === "del").length}`;
      return `<li><strong>${escapeHtml(entry.status)}</strong> ${escapeHtml(entry.oldPath === entry.path ? entry.path : `${entry.oldPath} → ${entry.path}`)} <span>${counts}</span></li>`;
    })
    .join("");
  const content = `<p>${escapeHtml(tour.summary)}</p><nav aria-label="Tour contents">${nav}</nav>
<div class="index"><h2>Changed files (${entries.length})</h2><ul>${index}</ul></div>
${chapters}<h2>Risks</h2><ul>${tour.risks.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>
<h2>Omissions</h2><ul>${tour.omissions.map((o) => `<li>${escapeHtml(o.path)} — ${escapeHtml(o.reason)}</li>`).join("")}</ul>`;
  return artifactPage({
    title: tour.title,
    commits: { before: base, after: head },
    css,
    content,
  });
}
